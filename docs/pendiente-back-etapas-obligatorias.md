# Tarea para el back: exigir las etapas obligatorias al publicar una feria

Este documento está pensado para dárselo a Claude Code abierto en la carpeta de `FeriaAcademica-backend`. Contiene el contexto, lo que hay que hacer, lo que no hay que tocar y cómo comprobarlo.

## Problema

El back marca siete etapas como obligatorias (`EventStage.IsRequired`), pero no lo hace cumplir en ningún momento. Hoy se puede crear y **publicar** una feria que solo tiene la etapa «Configuración».

Esa feria queda incompleta:

- Sin `Reception` no hay fecha límite de envío (`SubmissionDeadline` es `null`): los trabajos se pueden enviar en cualquier momento y `Work.CanSendBack` siempre es verdadero.
- Sin `Event`, `Evaluation`, `Results` o `Publication`, la línea de tiempo no dice cuándo ocurre la feria ni cuándo se evalúa o se publican los resultados.
- Las reglas entre etapas (`EnsureValidTimeline`) solo se aplican cuando las dos etapas existen con fechas, así que una feria a medias nunca choca con ninguna.

## Causa (ya verificada en el código, back en `257a776`)

- `src/FeriaAcademica.Domain/Events/EventStage.cs`: `IsRequired => Type is not (Call or Nomination or Registration)`. Solo se lee en `Repositories.cs` (`EventStageReadModel`) para llenar `EventStageDto.IsRequired`. Ninguna regla lo usa.
- `AcademicEvent.Publish()` solo exige estar en `Configuration` y tener **al menos una** etapa activa (`"At least one stage must be active."`).
- `CreateEventHandler` programa las etapas que lleguen en `Stages`, sin revisar cuáles faltan. Está bien así: la feria nace en configuración y se arma después.
- `AcademicEvent.RemoveStage` solo impide que una feria publicada se quede sin ninguna etapa (`"A published event must keep at least one active stage."`), así que se podría publicar completa y luego quitar una obligatoria.

## Comportamiento esperado

1. **Al publicar** (`POST /api/events/{id}/publish`): la feria debe tener las 7 etapas obligatorias en la línea de tiempo (no `Disabled`) y **con fecha de inicio y de fin**:
   `Configuration`, `Reception`, `Admission`, `Event`, `Evaluation`, `Results`, `Publication`.
   Si falta alguna, `DomainException` con este texto exacto (el front ya lo traduce):

   ```
   The event cannot be published without its required stages: Reception, Admission.
   ```

   Es decir, el prefijo `The event cannot be published without its required stages: ` seguido de los tipos que faltan, en el orden del enum, separados por `", "` y con punto final.

2. **Al quitar una etapa** (`DELETE /api/events/{id}/stages/{type}`) de una feria que ya no está en `Configuration`: si la etapa es obligatoria, `DomainException` con este texto exacto (el front ya lo traduce):

   ```
   A required stage cannot be removed from a published event.
   ```

   En `Configuration` se puede seguir quitando cualquier etapa.

3. `Call`, `Nomination` y `Registration` siguen siendo opcionales: no se exigen en ningún caso.

## Cómo implementarlo

1. En `EventStage`, sacar la regla a un método estático para usarla sin tener la etapa, por ejemplo `public static bool IsRequiredType(StageType type)`, y que la propiedad `IsRequired` lo use. Así hay una sola definición.
2. En `AcademicEvent.Publish()`, después de comprobar el estado:

   ```csharp
   var missing = Enum.GetValues<StageType>()
       .Where(t => EventStage.IsRequiredType(t)
           && !_stages.Any(s => s.Type == t && s.Status != StageStatus.Disabled && s.StartDate is not null && s.EndDate is not null))
       .ToList();
   if (missing.Count > 0)
       throw new DomainException($"The event cannot be published without its required stages: {string.Join(", ", missing)}.");
   ```

   La comprobación de "al menos una etapa activa" queda cubierta por esta; se puede dejar o quitar (el front traduce las dos).
3. En `AcademicEvent.RemoveStage`, si `Status != EventStatus.Configuration` y `stage.IsRequired`, lanzar la excepción del punto 2 antes de `stage.Disable()`.
4. No hace falta migración: no cambia el esquema.

## Pruebas que hay que añadir o ajustar

Nuevas (dominio):

- Publicar con solo `Configuration` falla y el mensaje nombra las 6 que faltan, en orden.
- Publicar con las 7 obligatorias con fechas (y sin las opcionales) funciona.
- Una obligatoria activa pero sin fechas cuenta como faltante.
- Quitar una obligatoria de una feria publicada falla; quitar una opcional funciona; en `Configuration` se puede quitar cualquiera.

Existentes que **se van a romper**, porque publican ferias con una línea de tiempo parcial. Hay que darles una línea de tiempo completa y válida (sirve de modelo `FullTimeline()` de `tests/FeriaAcademica.Domain.Tests/EventTimelineTests.cs`, que ya cumple las reglas de `EnsureValidTimeline`):

- `tests/FeriaAcademica.Api.Tests/ApiFactory.cs:113`
- `tests/FeriaAcademica.Domain.Tests/AcademicEventTests.cs:105` y `:130`
- `tests/FeriaAcademica.Domain.Tests/AttendanceTests.cs:22`
- `tests/FeriaAcademica.Domain.Tests/CertificateTests.cs:20`
- `tests/FeriaAcademica.Domain.Tests/EventStageEditingTests.cs:77`
- `tests/FeriaAcademica.Domain.Tests/RecognitionCertificateTests.cs:16`

Conviene crear un ayudante compartido en los proyectos de pruebas en lugar de repetir las 7 etapas en cada archivo. Ejecutar toda la suite (`dotnet test`) antes de terminar. Si `dotnet watch` está corriendo, bloquea las DLL: pararlo antes de compilar o probar.

## Qué NO tocar

- La creación de ferias (`POST /api/events`): sigue aceptando cualquier subconjunto de etapas, o ninguna.
- Las ferias que ya están publicadas, en curso o cerradas: la regla se aplica solo al pasar de `Configuration` a `Published`. Tampoco los datos de prueba (`datos_prueba.sql` inserta ferias ya publicadas).
- Las reglas entre etapas (`EnsureValidTimeline`) y el contrato de `GET /api/events/{id}/stages` (incluido `isRequired`).
- Los textos de los dos mensajes nuevos: el front los reconoce tal cual (`src/app/core/api/api-error.ts`).

## Cómo comprobarlo a mano

1. Levantar el back (puerto 5100) e iniciar sesión como `admin@unicauca.edu.co`.
2. Crear una feria con `POST /api/events` y programar solo `Configuration` con `PUT /api/events/{id}/stages/Configuration`.
3. `POST /api/events/{id}/publish`: debe responder 400 con `The event cannot be published without its required stages: Reception, Admission, Event, Evaluation, Results, Publication.`
4. Programar el resto con fechas que cumplan las reglas, por ejemplo (UTC):

   | Etapa | Inicio | Fin |
   |---|---|---|
   | Configuration | 2027-01-01T13:00:00Z | 2027-01-10T22:00:00Z |
   | Reception | 2027-01-11T13:00:00Z | 2027-02-10T22:00:00Z |
   | Admission | 2027-01-11T13:00:00Z | 2027-02-15T22:00:00Z |
   | Event | 2027-02-20T13:00:00Z | 2027-02-22T22:00:00Z |
   | Evaluation | 2027-02-20T13:00:00Z | 2027-02-22T22:00:00Z |
   | Results | 2027-02-23T13:00:00Z | 2027-02-25T22:00:00Z |
   | Publication | 2027-02-26T13:00:00Z | 2027-02-28T22:00:00Z |

5. Publicar de nuevo: 200. Luego `DELETE /api/events/{id}/stages/Reception`: 400 con `A required stage cannot be removed from a published event.`
6. En el front (http://localhost:4200, Ferias > Configurar) el botón «Publicar feria» muestra el mensaje en español.

## Lo que ya hace el front

- En «Etapas disponibles» cada obligatoria dice "* obligatoria".
- «Publicar feria» ya no abre la confirmación si falta alguna obligatoria con fechas: baja hasta la lista y las que faltan titilan dos veces en rojo tenue. Pero es solo el front: llamando a la API directamente se puede publicar igual, por eso hace falta la regla en el back.
- Ya traduce los dos mensajes nuevos.

## Entrega

- Rama propia a partir de `main` y Pull Request. Mensaje de commit claro, sin líneas de coautoría.
- Describir en la PR la regla, los mensajes y las pruebas ajustadas.
- Avisar al front cuando se mergee.
