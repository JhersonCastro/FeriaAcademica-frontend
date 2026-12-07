# Pendientes del back: todo lo que falta implementar

Documento único, al 6 de diciembre de 2026, con el back en `7485537` (PR #38 mergeado). Está pensado para dárselo a Claude Code abierto en la carpeta de `FeriaAcademica-backend`. Reemplaza a `pendiente-back-inconsistencias.md`; los demás `pendiente-back-*.md` de esta carpeta ya están resueltos (ver la parte D).

Tiene cuatro partes:

- **Parte A** (prioridad): inconsistencias. **El front ya está programado contra lo que se describe aquí**, así que hay que implementarlo tal cual.
- **Parte B**: pendientes antiguos que siguen abiertos. El front todavía no los usa; el contrato es una propuesta y hay que avisar al front al mergear.
- **Parte C**: funcionalidades grandes sin definir. No implementar sin acordarlas antes con el front.
- **Parte D**: lo que ya está resuelto, como referencia.

## Reglas generales

- Los mensajes de error nuevos deben tener **exactamente** el texto indicado: el front los traduce comparando el texto. `{Status}` es el nombre del estado en inglés (`Configuration`, `Closed`…).
- No cambiar el texto de los mensajes que ya existen.
- Los campos nuevos de los DTO van en camelCase en el JSON, como el resto.
- Una rama y una PR por punto (o por grupo de puntos relacionados), a partir de `main`. Mensajes de commit claros, sin líneas de coautoría.
- Ejecutar `dotnet test` antes de cada PR. Si `dotnet watch` está corriendo, bloquea las DLL: pararlo antes de compilar o probar.
- Avisar al front cuando se mergee cada punto. Si algo no se puede hacer como se describe, avisar antes de cambiarlo.

---

# Parte A: inconsistencias (el front ya las espera)

Verificadas en el código del back y, cuando se pudo, en la API local (Docker con `datos_prueba.sql` y ferias creadas a mano). Las decisiones de producto ya están tomadas.

## A1. Varias acciones no revisan el estado de la feria (prioridad alta)

### Problema

Solo `RegisterForEventHandler` y `ScanAttendanceHandler` llaman a `AcademicEvent.EnsureIsLive()`. Las demás acciones de una feria no miran su estado; algunas solo miran la fecha límite de recepción (`SubmissionDeadline`), que es `null` cuando la feria no tiene la etapa `Reception`.

| Acción | Handler | Qué revisa hoy |
|---|---|---|
| Crear trabajo | `CreateWorkHandler` | solo el fin de `Reception` |
| Adjuntar enlace o archivo | `AddArtifactHandler`, `UploadArtifactFileHandler` | solo el fin de `Reception` |
| Enviar trabajo | `SubmitWorkHandler` | solo el fin de `Reception` |
| Abrir revisión | `StartReviewHandler` | nada del evento |
| Decidir revisión | `DecideReviewHandler` | solo el fin de `Reception`, y solo para `SendBack` |
| Enviar invitación | `SendInvitationHandler` | nada del estado |

### Evidencia

- La feria **«FERIA FIET 2027»** está `Closed` y no tiene `Reception` (sus etapas son Configuration, Call, Publication y Event sin fechas), así que `SubmissionDeadline` es `null`.
- `GET /api/reviews/assigned` del profesor devuelve su trabajo «aaa» `InReview` con `canSendBack: true`: en una feria cerrada se puede aprobar, rechazar o devolver para corregir, y el estudiante podría corregir y reenviar.
- Además, `Work.Create`, `AddArtifact` y `Submit` solo comparan con el **fin** de `Reception` (`EnsureBeforeDeadline`): se pueden crear y enviar trabajos antes de que la recepción empiece.

### Comportamiento esperado

"Feria activa" = estado `Published` o `InProgress`.

- **Trabajos** (crear, adjuntar enlace o archivo, enviar): solo con la feria activa y, si `Reception` tiene fechas, entre su inicio y su fin. Mensajes, en este orden de comprobación:
  - `An event in state {Status} does not accept works.`
  - `The reception stage has not started yet.`
  - el de la fecha límite que ya existe (`The call is closed: ...`).
- **Revisiones** (abrir y decidir): solo con la feria activa. Mensaje: `An event in state {Status} does not accept reviews.`
- **`canSendBack`** (en `AssignedWorkDto` y en `Work.CanSendBack`): también `false` si la feria no está activa.
- **Invitaciones**: solo en `Configuration`, `Published` o `InProgress`. Mensaje: `An event in state {Status} does not accept invitations.`
- La versión final (`SubmitFinalVersion`) y retirar un trabajo (`Withdraw`) siguen como están.

### Campos nuevos (para que el front avise antes de intentar)

- `EventDto` (`GET /api/events`): `submissionOpensAt` (`DateTime?`), el inicio de la etapa `Reception`, o `null` si no tiene. Va junto a `submissionDeadline`.
- `WorkDto` (`GET /api/works/{id}`) y `AssignedWorkDto` (`GET /api/reviews/assigned` y `/approved`): `eventStatus` (`string`), el estado de la feria del trabajo, con el mismo valor que `EventDto.status` (ver A6: `InProgress` incluido).

### Pruebas

Por cada acción: falla en `Closed` y `Cancelled` (y en `Configuration`, salvo invitaciones); funciona en `Published`. Para trabajos, falla antes del inicio de `Reception`. `canSendBack` es `false` en una feria cerrada aunque no tenga `Reception`. Los DTO traen `submissionOpensAt` y `eventStatus`.

---

## A2. Un trabajo devuelto se puede reenviar sin adjuntos nuevos (prioridad alta)

### Problema

Desde el PR #37 los adjuntos van por intento y el revisor solo ve los del intento actual (`AssignedWorkReadModel`: `a.Attempt == r.CurrentAttempt || a.IsFinal`). Pero `Work.Submit` revisa `_artifacts.Count == 0` sobre **todos** los intentos.

Resultado: después de `SendBack` (que sube `CurrentAttempt`), el estudiante puede reenviar sin subir nada y al revisor le llega el intento nuevo **vacío**.

### Comportamiento esperado

`Submit` exige al menos un adjunto del intento actual que no sea la versión final:

```csharp
if (!_artifacts.Any(a => a.Attempt == CurrentAttempt && !a.IsFinal))
    throw new DomainException("A work needs at least one artifact to be submitted.");
```

Mismo mensaje que hoy (el front ya lo traduce y ya exige esto por su cuenta).

### Pruebas

Devolver un trabajo con adjuntos en el intento 1 e intentar reenviarlo sin subir nada: falla. Subir un adjunto en el intento 2 y reenviar: funciona.

---

## A3. Una feria con dos reglas de etapas rotas queda imposible de editar (prioridad alta)

### Problema

`ScheduleStage`, `RescheduleStage` y `RemoveStage` llaman a `EnsureValidTimeline()`, que revisa **las 13 reglas de toda la línea de tiempo**, no solo las de la etapa que se cambia. Las ferias creadas antes del PR #37 pueden tener reglas rotas, y cada cambio individual deja al menos una rota, así que todos fallan.

### Evidencia

La feria **«feria test 123»** (`Published`, id `8fe9524c-69f1-4dbd-b481-5d7ec4c9b574`) tiene, en UTC:

- Reception empieza el 17 nov.
- Nomination empieza el 15 nov: rompe "Nomination.start must be the same day as Reception.start".
- Admission empieza el 19 nov: rompe "Admission.start must be the same day as Reception.start".

Revisando el código, cualquier cambio de una sola etapa falla: corregir Nomination deja rota la regla de Admission y al revés; mover el inicio de Reception no puede coincidir a la vez con el 15 y el 19; quitar Nomination deja rota la de Admission (y Admission es obligatoria); cambiar una etapa sin relación (por ejemplo Results) también falla. No se ejecutaron esas peticiones para no modificar la feria; se dedujo del código.

Aparte de los datos viejos, pasa algo parecido en ferias nuevas: mover el inicio de `Reception` obliga a mover en el mismo cambio `Nomination` y `Admission` (deben empezar el mismo día), y eso no se puede hacer porque cada `PUT` cambia una sola etapa.

### Comportamiento esperado

1. Al programar, editar o quitar **una** etapa, revisar solo las reglas en las que participa esa etapa (la etapa es uno de los dos lados de la regla). Así se pueden corregir las reglas rotas una a una y editar etapas que no tienen nada que ver.
2. Nuevo endpoint para cambiar varias etapas a la vez, solo super admin:

   ```
   PUT /api/events/{id}/stages
   { "stages": [ { "type": "Reception", "startDate": "2027-01-11T13:00:00Z", "endDate": "2027-02-10T22:00:00Z" }, ... ] }
   ```

   - Cada elemento se comporta como el `PUT /api/events/{id}/stages/{type}` actual (programa la etapa o la vuelve a añadir si estaba quitada). Las etapas que no vienen no cambian.
   - Se aplican todas y **después** se revisan las reglas en las que participa alguna de las etapas enviadas. Si alguna falla, no se guarda nada y se responde 400 con el mismo texto de regla que hoy.
   - Un mismo tipo repetido en la lista: 400 `The {Type} stage appears more than once.` (el mismo texto que ya usa `CreateEventHandler`).
   - Mismas restricciones de estado que el `PUT` individual. Respuesta 204.

### Pruebas

- Con dos reglas rotas e independientes, corregir una funciona y la otra sigue rota.
- Cambiar una etapa sin relación con las reglas rotas funciona.
- El endpoint en lote mueve Reception, Nomination y Admission juntas a otro día; si el lote deja una regla rota, no guarda nada.

---

## A4. "El mismo día" se compara en UTC (prioridad media)

### Problema

Las reglas de "mismo día" (`Nomination`/`Admission` con `Reception`, `Evaluation` con `Event`) usan `.Date` sobre fechas UTC. En Colombia (UTC−5), cualquier hora desde las 7:00 p. m. ya es el día siguiente en UTC.

Ejemplo: Reception empieza el 1 nov a las 8:00 a. m. y Nomination el 1 nov a las 8:00 p. m. (hora de Colombia). Para el usuario es el mismo día; el back lo rechaza.

### Comportamiento esperado

Comparar el día en hora de Colombia: restar 5 horas a cada instante UTC antes de tomar `.Date` (Colombia no tiene horario de verano, así que el desfase fijo basta y no depende de los datos de zona horaria de la imagen de Docker). El front ya compara así.

### Pruebas

Reception 1 nov 13:00 UTC y Nomination 2 nov 01:00 UTC (1 nov 8:00 p. m. en Colombia): se acepta. Reception 1 nov 13:00 UTC y Nomination 2 nov 13:00 UTC: se rechaza. Reception 1 nov 04:00 UTC (31 oct 11:00 p. m. en Colombia) y Nomination 1 nov 13:00 UTC: se rechaza.

---

## A5. La etapa «Evaluación» no coincide con cuándo se puede evaluar (prioridad media)

### Problema

- La regla de la línea de tiempo pone `Evaluation` **durante** el evento (empieza el mismo día que `Event` y termina antes de que este acabe).
- Pero los asistentes solo pueden responder cuando la feria está `Closed` o `Archived` (`EvaluationPolicy.EnsureCanAnswer` en `Domain/Evaluation/Evaluation.cs` → `academicEvent.IsFinished`; `ListPendingAsync` filtra igual).

Con los datos de prueba, la «Feria Academica 2026» tiene Evaluación "en curso" (5 a 8 de diciembre) y nadie puede evaluar hasta que alguien la cierre a mano.

### Comportamiento esperado (decidido)

Se evalúa **mientras la etapa `Evaluation` está abierta** (entre su inicio y su fin), sin importar si la feria ya se cerró. Siguen valiendo las demás condiciones (asistió, no es su trabajo, el trabajo está aprobado). Las reglas de la línea de tiempo no cambian.

- Si la feria no tiene `Evaluation` con fechas (ferias viejas), se mantiene lo de hoy: se evalúa cuando la feria está `Closed` o `Archived`.
- Fuera de la ventana, mensaje: `The evaluation stage is not open.` (reemplaza a `The evaluation opens when the event is closed.`, que solo queda para el caso de ferias sin `Evaluation` con fechas).
- `GET /api/evaluations/pending` lista las ferias que cumplen lo anterior **en este momento**, y cada una trae un campo nuevo `evaluationEndsAt` (`DateTime?`): el fin de la etapa `Evaluation`, o `null` en el caso de ferias viejas.
- Las preguntas se siguen pudiendo editar hasta la primera respuesta, como hoy.

### Pruebas

Dentro de la ventana y habiendo asistido: puede responder aunque la feria esté `Published`. Antes del inicio o después del fin: `The evaluation stage is not open.`. Feria sin `Evaluation` con fechas: solo cuando está cerrada. `pending` trae `evaluationEndsAt`.

---

## A6. Estados de la feria que nunca se alcanzan (prioridad media)

### Problema

`EventStatus` tiene `InProgress`, `Archived` y `Cancelled`, y hay código que los consulta (`Close`, `EnsureIsLive`, `IsFinished`, las reglas de etapas), pero **nada los asigna**: no hay método ni endpoint que pase una feria a esos estados. `CancellationReason` existe y nunca se llena.

### Comportamiento esperado (decidido)

- **`InProgress` calculado**: una feria guardada como `Published` se informa como `InProgress` mientras su etapa `Event` está abierta (entre su inicio y su fin). No se guarda: se calcula al leer, como el estado de las etapas. Afecta a `GET /api/events` y al `eventStatus` nuevo de A1. Todo lo que hoy acepta `Published` acepta también este caso (ya pasa con `EnsureIsLive` y `Close`).
- **Cancelar**: `POST /api/events/{id}/cancel`, solo super admin, cuerpo `{ "reason": "..." }`, 204.
  - Permitido desde `Configuration`, `Published` o `InProgress`. Si no: `An event in state {Status} cannot be cancelled.`
  - Motivo obligatorio (sin espacios sobrantes; máximo 500 caracteres): `A cancellation reason is required.` / `The cancellation reason can have at most 500 characters.`
  - Guarda `Status = Cancelled` y `CancellationReason`. Una feria cancelada no admite inscripciones, asistencia, trabajos, revisiones, invitaciones ni cambios de etapas (ya lo cubren las comprobaciones de estado).
- **Archivar**: `POST /api/events/{id}/archive`, solo super admin, sin cuerpo, 204. Solo desde `Closed`; si no: `Only a closed event can be archived.`
- `EventDto` trae un campo nuevo `cancellationReason` (`string?`), `null` salvo en ferias canceladas.

### Pruebas

Cancelar desde cada estado permitido y no permitido; motivo vacío y demasiado largo; archivar desde `Closed` y desde otro estado; `GET /api/events` informa `InProgress` durante la etapa `Event` y `Published` fuera de ella.

---

## A7. Las fechas de la feria abarcan todas las etapas, no los días del evento (prioridad baja)

### Problema

`EventDto.StartDate` y `EndDate` son el mínimo y el máximo de todas las etapas activas (`Repositories.cs`, `EventReadModel.ListAsync`). Desde que existe la etapa `Event`, eso ya no es "cuándo es la feria": la «Feria Academica 2026» sale del 26 sep (inicio de Configuración) al 8 dic, aunque el evento es del 5 al 8 dic.

### Comportamiento esperado (decidido)

`StartDate` y `EndDate` pasan a ser las fechas de la etapa `Event` cuando las tiene; si no, el mínimo y el máximo de las etapas como hasta ahora. El orden del listado sigue siendo por `StartDate`. Sin campos nuevos.

---

## A8. Código sin uso y detalles menores (prioridad baja)

- `Features/Works/Commands/ReopenWork`: el comando existe pero no tiene endpoint. **No exponerlo por ahora** (el front no tiene dónde mostrar los trabajos rechazados al profesor). Se puede dejar como está.
- `CreateEventCommand.cs`: el comentario del parámetro `Type` lista 9 etapas y le falta `Event` (el código sí lo acepta). Corregir el comentario.
- Ferias publicadas antes del PR #37 tienen `Event` sin fechas (en los datos locales: «Feria Relampago», «computrabajo», «feria 2028» y la cerrada «FERIA FIET 2027»). Solo informativo: no hace falta migración.

## Resumen de la parte A

Mensajes nuevos (el front ya los traduce):

```
An event in state {Status} does not accept works.
The reception stage has not started yet.
An event in state {Status} does not accept reviews.
An event in state {Status} does not accept invitations.
The evaluation stage is not open.
An event in state {Status} cannot be cancelled.
A cancellation reason is required.
The cancellation reason can have at most 500 characters.
Only a closed event can be archived.
```

Cambios de contrato (el front ya los usa):

| Dónde | Cambio |
|---|---|
| `GET /api/events` (`EventDto`) | `submissionOpensAt`, `cancellationReason`; `status` puede venir `InProgress`; `startDate`/`endDate` = fechas de `Event` si las tiene |
| `GET /api/works/{id}` (`WorkDto`) | `eventStatus` |
| `GET /api/reviews/assigned` y `/approved` (`AssignedWorkDto`) | `eventStatus`; `canSendBack` también `false` con la feria no activa |
| `GET /api/evaluations/pending` | `evaluationEndsAt` por feria |
| `PUT /api/events/{id}/stages` | nuevo: varias etapas a la vez |
| `POST /api/events/{id}/cancel` | nuevo, cuerpo `{ "reason": "..." }` |
| `POST /api/events/{id}/archive` | nuevo |

---

# Parte B: pendientes antiguos todavía abiertos (el front aún no los usa)

Llevan tiempo en la lista de pendientes y siguen sin hacerse en `7485537`. El contrato de cada uno es una **propuesta**: si se implementa así, el front lo adapta después. Avisar al mergear.

## B1. Marcar todas las notificaciones como leídas (prioridad media, pequeño)

Hoy solo existe `POST /api/notifications/{id}/read`: para vaciar la bandeja hay que marcar una por una.

- Nuevo `POST /api/notifications/read-all`, para el usuario con sesión: marca como leídas todas sus notificaciones sin leer. 204, también si no había ninguna.
- Si el canal SSE de notificaciones publica cambios de estado, no hace falta publicar uno por cada notificación.
- Pruebas: marca solo las del usuario que llama; las de otros usuarios quedan igual; llamarlo dos veces no falla.

## B2. Tipo de adjunto por nombre (prioridad baja, pequeño)

`AddArtifactRequest(ArtifactType Type, ...)` en `WorksController` no tiene `JsonStringEnumConverter`, así que en JSON el tipo solo se acepta como número (`0` = Document…). Las demás peticiones con enums (`DecisionRequest`, `QuestionRequest`) ya aceptan el nombre.

- Agregar `[property: JsonConverter(typeof(JsonStringEnumConverter))]` a `Type` en `AddArtifactRequest`. El conversor acepta también números, así que el front actual (que manda números) sigue funcionando.
- `[FromForm] ArtifactType type` de la subida de archivos ya acepta el nombre: no cambiarlo.
- Pruebas: `"type": "Poster"` y `"type": 1` crean el mismo tipo; un nombre que no existe responde 400.

## B3. Posición en la cola de revisión (prioridad baja)

El estudiante no sabe cuántos trabajos tiene delante en la cola de su profesor.

- `MyWorkDto` (`GET /api/works/mine`) y `WorkDto` (`GET /api/works/{id}`): campo nuevo `queuePosition` (`int?`). Es la posición, empezando en 1, del trabajo entre los `Submitted` del mismo profesor ordenados por `EnqueuedAt` del intento actual. `null` si el trabajo no está `Submitted`.
- `AssignedWorkDto`: mismo campo, para que el profesor vea el orden.
- Pruebas: tres trabajos enviados al mismo profesor salen 1, 2 y 3; al abrir la revisión del primero, los otros pasan a 1 y 2; un trabajo en `Draft` o `InReview` da `null`.

## B4. Registro propio de cuentas (prioridad baja; confirmar con el equipo antes)

Hoy las cuentas solo las crea el super admin o se crean al aceptar una invitación. No existe `POST /api/auth/register`.

Propuesta, si el equipo decide que haya registro abierto:

- `POST /api/auth/register`, sin sesión, cuerpo `{ "fullName": "...", "email": "...", "password": "..." }`.
- Mismas validaciones que al crear un usuario (nombre, correo, política de contraseña de Identity) y mismo mensaje si el correo ya existe (`A user with this email already exists.`).
- La cuenta nace **sin roles en ninguna feria** (los roles siguen llegando por invitación o por el super admin) y activa, sin correo de activación, para que funcione también sin SMTP. Si se prefiere exigir activación por correo, avisar al front.
- Limitar las peticiones por IP (por ejemplo con `AddRateLimiter`) para que no se use para crear cuentas en masa. Hoy no hay ningún límite por IP en la API: el login solo bloquea la cuenta 15 minutos tras 5 intentos fallidos.
- Respuesta 201. No inicia sesión: el usuario entra luego con `POST /api/auth/login`.

## B5. Plantilla del certificado, HU-062 (prioridad baja; confirmar con el equipo antes)

Los certificados (`GET /api/certificates/events/{eventId}/{type}/pdf`) salen siempre con el mismo diseño y texto. La HU-062 pide que el super admin personalice la plantilla por feria. En el Figma hay un frame de propuesta («HU-062 · Plantilla»).

Propuesta mínima:

- `GET /api/events/{id}/certificate-template` y `PUT /api/events/{id}/certificate-template`, solo super admin, con `{ "title": "...", "body": "...", "signerName": "...", "signerRole": "..." }`.
- `body` admite los marcadores `{nombre}`, `{feria}`, `{tipo}` y `{fecha}`, que se reemplazan al generar el PDF. Un marcador desconocido responde 400.
- Si la feria no tiene plantilla, el `GET` devuelve la de por defecto (el texto actual) y los PDF siguen como hoy.
- Pruebas: el PDF usa la plantilla guardada; sin plantilla, sale igual que hoy; marcador desconocido, 400.

---

# Parte C: funcionalidades grandes sin definir (no implementar sin acordar)

Están en el Figma o en el modelo de dominio, pero no tienen endpoints ni pantallas, y falta decidir cómo funcionan. Se listan para no perderlas; cada una necesita su propio documento antes de programarse.

- **Calificación por jurado y rúbricas**: el rol Jurado existe, pero no tiene pantallas ni endpoints.
- **Resultados y ranking**: `WorkResult` (puntajes de jurado y de asistentes, puntaje final y posición) existe en el dominio, pero nada lo calcula. Las etapas `Results` y `Publication` no tienen efecto.
- **Pesos y desempate de la feria**: `JuryWeight`, `AttendeeWeight` y `TieBreakRulesJson` existen en `AcademicEvent`, sin endpoint para cambiarlos.
- **Nominación**: la etapa `Nomination` existe, pero no hay forma de nominar trabajos.
- **Solicitudes de participación**: `InvitationOrigin.Request` existe en el modelo, sin endpoint.
- **Plantillas de feria**: `TemplateId` existe en `AcademicEvent`, sin endpoints.
- **Reabrir trabajos rechazados**: `ReopenWork` existe sin endpoint (ver A8).
- **Del Figma, sin nada en el back**: portal público, foros, auditoría, consentimiento y datos de menores, y preferencias de notificación.

---

# Parte D: ya resuelto (referencia)

Los demás documentos de esta carpeta ya se implementaron; se dejan como historial:

| Documento | Resuelto en |
|---|---|
| `pendiente-back-version-final.md` | PR #30 |
| `pendiente-back-estado-de-las-etapas.md` | PR #31 |
| `pendiente-back-fechas-de-la-feria.md` | PR #32 (A7 cambia su significado) |
| `pendiente-back-nombre-del-archivo.md` | PR #33 |
| `pendiente-back-trabajos-aprobados-del-profesor.md` | PR #33 |
| `pendiente-back-fuentes-del-certificado.md` | PR #34 |
| `pendiente-back-tiempo-real-sse.md` | PR #35 |
| `pendiente-back-etapas-obligatorias.md` | PR #38 |
