import { describe, expect, it } from 'vitest';
import { setLanguage } from '../src/i18n';
import { expectedIso, gradeIso } from '../src/core/grading/gradeIso';
import { isoSheetSizeFor } from '../src/core/drawing';
import { translateIso } from '../src/core/iso/isoLattice';
import { pieceFrom } from '../src/core/piece';
import { computeViews } from '../src/core/views';
import { buildToIsoPdf, buildToPiecePdf, buildToViewsPdf, pdfFileName, pdfText, type PdfCommon } from '../src/ui/pdf';

// 1×1 transparent PNG.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const common: PdfCommon = {
  exerciseTitle: 'Pieza con rampa — nivel 2',
  mode: 'toViews',
  profileSide: 'left',
  studentName: 'Lucía Núñez',
  group: '3.º B',
  date: new Date(2026, 11, 9, 10, 30),
  corrections: 3,
  isoImage: { url: PNG, width: 900, height: 700 },
  summary: [{ label: 'Alzado', ok: true }, { label: 'Planta', ok: false }],
  messages: ['Planta: sobra 1 línea.', 'La planta va debajo del alzado, no a su derecha.'],
};

describe('PDF export', () => {
  it('builds safe file names', () => {
    expect(pdfFileName('Pieza con rampa — nivel 2', 'Lucía Núñez')).toBe('vistas_pieza_con_rampa_nivel_2_lucia_nunez.pdf');
    expect(pdfFileName('Ejercicio', '')).toBe('vistas_ejercicio_alumno.pdf');
  });

  it('names the file in the active language', () => {
    setLanguage('ru');
    expect(pdfFileName('Ступенька', 'Иван Петров')).toBe('виды_ступенька_иван_петров.pdf');
    expect(pdfFileName('', '')).toBe('виды_задание_ученик.pdf');
    setLanguage('en');
    expect(pdfFileName('!!', '')).toBe('views_exercise_student.pdf');
    setLanguage('es');
  });

  it('keeps Spanish characters and replaces the ones standard fonts lack', () => {
    expect(pdfText('Año, ñandú, «planta», 3.º — ✔')).toBe('Año, ñandú, «planta», 3.º - ?');
  });

  it('generates both kinds of report', () => {
    const a = buildToViewsPdf(common, {
      width: 12, height: 12,
      drawn: { solid: ['1,1,h', '1,1,v'], dashed: ['3,1,h'] },
      marks: { extra: ['1,1,v'], missing: ['2,1,v'], missingHidden: ['4,1,h'], wrongStyle: ['3,1,h'] },
      gradeHidden: true,
    });
    expect(a.getNumberOfPages()).toBe(1);
    expect(a.output('arraybuffer').byteLength).toBeGreaterThan(1000);
    const b = buildToPiecePdf({ ...common, mode: 'toPiece' }, ['Alzado', 'Planta', 'Perfil izquierdo'].map((label) => ({
      label, ok: label !== 'Planta', target: ['0,0,h', '0,0,v', '1,0,v', '0,1,h'], student: ['0,0,h', '0,0,v'], extra: [], missing: ['1,0,v', '0,1,h'],
    })));
    expect(b.getNumberOfPages()).toBe(1);
  });

  it('generates the isometric report, with the exercise views instead of a picture of the piece', () => {
    const piece = pieceFrom([2, 1, 2], [[0, 0, 0], [1, 0, 0], [0, 0, 1]]);
    const exp = expectedIso(piece, 'left');
    const solid = translateIso(exp.view.visible, 12, 12);
    const g = gradeIso(exp, { solid, dashed: new Set() });
    const { width, height } = isoSheetSizeFor(piece);
    const doc = buildToIsoPdf(
      { ...common, mode: 'toPiece', answerIso: true, isoImage: undefined, targetViews: { piece, views: computeViews(piece, 'left') } },
      { width, height, drawn: { solid, dashed: [] }, marks: g, gradeHidden: false },
    );
    expect(doc.getNumberOfPages()).toBe(1);
    expect(doc.output('arraybuffer').byteLength).toBeGreaterThan(1000);
  });
});
