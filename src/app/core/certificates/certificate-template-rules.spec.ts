import { translateApiMessage } from '../api/api-error';
import {
  BODY_MAX,
  SIGNER_MAX,
  TITLE_MAX,
  TemplateDraft,
  draftFromTemplate,
  fillPlaceholders,
  insertAt,
  previewCertificate,
  sameDraft,
  templateError,
  toRequest,
  unknownPlaceholders,
} from './certificate-template-rules';

const GOOD: TemplateDraft = {
  title: 'Certificado de {tipo}',
  body: 'Se certifica que {nombre} obtuvo el certificado de {tipo} en {feria} el {fecha}.',
  signerName: 'Dra. Ana María Pérez',
  signerRole: 'Decana de la Facultad',
};

describe('certificate template rules', () => {
  describe('unknownPlaceholders', () => {
    it('accepts the four markers', () => {
      expect(unknownPlaceholders('{nombre} {feria} {tipo} {fecha}')).toEqual([]);
    });

    it('lists the others, as written', () => {
      expect(unknownPlaceholders('Hola {nombre}, tu {trabajo} y {Fecha} y {}')).toEqual([
        '{trabajo}',
        '{Fecha}',
        '{}',
      ]);
    });

    it('ignores text without braces', () => {
      expect(unknownPlaceholders('Sin marcadores')).toEqual([]);
    });
  });

  describe('templateError', () => {
    it('is null for a good text', () => {
      expect(templateError(GOOD)).toBeNull();
    });

    it('needs a title and a body, not the signer', () => {
      expect(templateError({ ...GOOD, title: '   ' })).toBe(
        'El título del certificado es obligatorio.',
      );
      expect(templateError({ ...GOOD, body: '' })).toBe('El texto del certificado es obligatorio.');
      expect(templateError({ ...GOOD, signerName: '', signerRole: '' })).toBeNull();
    });

    it('counts the length after trimming, so the limit itself is fine', () => {
      expect(templateError({ ...GOOD, title: 'a'.repeat(TITLE_MAX) })).toBeNull();
      expect(templateError({ ...GOOD, title: ` ${'a'.repeat(TITLE_MAX)} ` })).toBeNull();
      expect(templateError({ ...GOOD, title: 'a'.repeat(TITLE_MAX + 1) })).toBe(
        'El título del certificado puede tener hasta 100 caracteres.',
      );
      expect(templateError({ ...GOOD, body: 'a'.repeat(BODY_MAX + 1) })).toBe(
        'El texto del certificado puede tener hasta 1000 caracteres.',
      );
      expect(templateError({ ...GOOD, signerName: 'a'.repeat(SIGNER_MAX + 1) })).toBe(
        'El nombre del firmante puede tener hasta 100 caracteres.',
      );
      expect(templateError({ ...GOOD, signerRole: 'a'.repeat(SIGNER_MAX + 1) })).toBe(
        'El cargo del firmante puede tener hasta 100 caracteres.',
      );
    });

    it('rejects a marker that does not exist, in any field', () => {
      const message =
        'El marcador {trabajo} no es válido. Usa {nombre}, {feria}, {tipo} o {fecha}.';
      expect(templateError({ ...GOOD, body: 'Tu {trabajo}' })).toBe(message);
      expect(templateError({ ...GOOD, title: '{trabajo}' })).toBe(message);
      expect(templateError({ ...GOOD, signerRole: '{trabajo}' })).toBe(message);
    });

    it('reports the first problem in the order the backend checks the fields', () => {
      expect(templateError({ title: '', body: '{x}', signerName: '', signerRole: '' })).toBe(
        'El título del certificado es obligatorio.',
      );
      expect(templateError({ ...GOOD, body: `{x} ${'a'.repeat(BODY_MAX)}` })).toBe(
        'El texto del certificado puede tener hasta 1000 caracteres.',
      );
    });

    it('says what the translation of the backend message says', () => {
      const cases: [string, TemplateDraft][] = [
        ['The certificate title is required.', { ...GOOD, title: '' }],
        ['The certificate body is required.', { ...GOOD, body: '' }],
        [
          'The certificate title can have at most 100 characters.',
          { ...GOOD, title: 'a'.repeat(101) },
        ],
        [
          'The certificate body can have at most 1000 characters.',
          { ...GOOD, body: 'a'.repeat(1001) },
        ],
        [
          'The certificate signer name can have at most 100 characters.',
          { ...GOOD, signerName: 'a'.repeat(101) },
        ],
        [
          'The certificate signer role can have at most 100 characters.',
          { ...GOOD, signerRole: 'a'.repeat(101) },
        ],
        ['The placeholder {trabajo} is not known.', { ...GOOD, body: 'Tu {trabajo}' }],
      ];
      for (const [backend, draft] of cases) {
        expect(translateApiMessage(backend), backend).toBe(templateError(draft));
      }
    });
  });

  describe('fillPlaceholders', () => {
    const values = {
      nombre: 'Laura',
      feria: 'FIET 2026',
      tipo: 'asistencia',
      fecha: '7 de diciembre',
    };

    it('replaces every marker, each time it appears', () => {
      expect(fillPlaceholders('{nombre} en {feria}. {nombre}.', values)).toBe(
        'Laura en FIET 2026. Laura.',
      );
    });

    it('leaves an unknown marker as written', () => {
      expect(fillPlaceholders('Tu {trabajo}', values)).toBe('Tu {trabajo}');
    });
  });

  describe('previewCertificate', () => {
    const values = { nombre: 'Laura', feria: 'FIET 2026', fecha: '7 de diciembre de 2026' };

    it('fills in the kind and the sample data', () => {
      expect(previewCertificate(GOOD, values, 'Participation')).toEqual({
        title: 'Certificado de participación',
        body: 'Se certifica que Laura obtuvo el certificado de participación en FIET 2026 el 7 de diciembre de 2026.',
        signerName: 'Dra. Ana María Pérez',
        signerRole: 'Decana de la Facultad',
      });
    });

    it('words each kind its own way', () => {
      expect(previewCertificate(GOOD, values, 'Attendance').title).toBe(
        'Certificado de asistencia',
      );
      expect(previewCertificate(GOOD, values, 'Recognition').title).toBe(
        'Certificado de reconocimiento',
      );
    });

    it('leaves out an empty signer', () => {
      const preview = previewCertificate(
        { ...GOOD, signerName: ' ', signerRole: '' },
        values,
        'Attendance',
      );
      expect(preview.signerName).toBeNull();
      expect(preview.signerRole).toBeNull();
    });
  });

  describe('request and draft', () => {
    it('trims the text and sends empty signer lines as null', () => {
      expect(
        toRequest({ title: ' T ', body: ' B ', signerName: '  ', signerRole: ' Cargo ' }),
      ).toEqual({ title: 'T', body: 'B', signerName: null, signerRole: 'Cargo' });
    });

    it('turns the backend template into the fields of the editor', () => {
      expect(
        draftFromTemplate({
          title: 'T',
          body: 'B',
          signerName: null,
          signerRole: 'Cargo',
          isDefault: true,
        }),
      ).toEqual({ title: 'T', body: 'B', signerName: '', signerRole: 'Cargo' });
    });

    it('compares drafts field by field', () => {
      expect(sameDraft(GOOD, { ...GOOD })).toBe(true);
      expect(sameDraft(GOOD, { ...GOOD, body: GOOD.body + ' ' })).toBe(false);
    });
  });

  describe('insertAt', () => {
    it('puts the marker at the caret', () => {
      expect(insertAt('Hola , bienvenido', '{nombre}', 5, 5)).toEqual({
        text: 'Hola {nombre}, bienvenido',
        caret: 13,
      });
    });

    it('replaces the selection', () => {
      expect(insertAt('Hola XXXX!', '{feria}', 5, 9)).toEqual({ text: 'Hola {feria}!', caret: 12 });
    });

    it('works with the selection given backwards and with an out-of-range caret', () => {
      expect(insertAt('abc', '{x}', 2, 1).text).toBe('a{x}c');
      expect(insertAt('abc', '{x}', 99, 99)).toEqual({ text: 'abc{x}', caret: 6 });
    });
  });
});
