/**
 * Development-only page (npm run dev → /dev/iso-sheet.html): the isometric
 * drawing sheet next to the views of a sample piece, to try drawing a
 * perspective with a mouse or touchpad. Not part of the build.
 */
import '../src/styles.css';
import { ISO_SHEET_MARGIN, createDrawing, drawnLines, isoSheetSizeFor } from '../src/core/drawing';
import { expectedIso, gradeIso } from '../src/core/grading/gradeIso';
import { isoLines } from '../src/core/iso/isoLattice';
import { drawIsoMarks } from '../src/ui/gradeResults';
import { type IsoSet, sheetOffset, translateIso } from '../src/core/iso/isoLattice';
import { computeIsoView } from '../src/core/iso/isoView';
import { cropToContent, type Piece } from '../src/core/piece';
import { SAMPLES } from '../src/core/samples';
import { type ProfileSide, computeViews } from '../src/core/views';
import { h, svg } from '../src/ui/dom';
import { Sheet2D } from '../src/ui/sheet2d/Sheet2D';
import { renderViewsSheet } from '../src/ui/viewSheet';

const app = document.getElementById('app')!;
let sheet: Sheet2D | null = null;

/** Moves the perspective inside the sheet margin. */
function placeOnSheet(sets: IsoSet[]): IsoSet[] {
  const off = sheetOffset(sets.flatMap((s) => [...s]), ISO_SHEET_MARGIN);
  return off ? sets.map((s) => translateIso(s, off[0], off[1])) : sets;
}

function render(index: number, side: ProfileSide, showSolution: boolean): void {
  sheet?.dispose();
  const piece: Piece = cropToContent(SAMPLES[index].exercise.piece);
  const { width, height } = isoSheetSizeFor(piece);
  sheet = new Sheet2D(createDrawing(width, height, 'iso'), { isoSide: side });
  if (showSolution) {
    const v = computeIsoView(piece, side);
    const [visible, hidden] = placeOnSheet([v.visible, v.hidden]);
    const g = svg('g', { class: 'demo-solution', opacity: '0.35' });
    sheet.appendLines(g, hidden, 'seg drawn dashed');
    sheet.appendLines(g, visible, 'seg drawn');
    sheet.overlay.append(g);
  }
  const views = h('div', { class: 'sheet-host' }, renderViewsSheet(piece, computeViews(piece, side), { showHidden: false }));
  const select = h(
    'select',
    { onchange: (e: Event) => render(Number((e.target as HTMLSelectElement).value), side, showSolution) },
    ...SAMPLES.map((s, i) => h('option', { value: String(i), selected: i === index }, `${s.level}. ${s.exercise.title}`)),
  );
  const sideSel = h(
    'select',
    { onchange: (e: Event) => render(index, (e.target as HTMLSelectElement).value as ProfileSide, showSolution) },
    h('option', { value: 'left', selected: side === 'left' }, 'Desde delante-izquierda'),
    h('option', { value: 'right', selected: side === 'right' }, 'Desde delante-derecha'),
  );
  const sol = h('input', { type: 'checkbox', checked: showSolution, onchange: () => render(index, side, !showSolution) });
  // Grading (development preview of phase 3; the real screen comes in phase 4).
  const exp = expectedIso(piece, side);
  const hiddenCheck = h('input', { type: 'checkbox' });
  const missingCheck = h('input', { type: 'checkbox' });
  const result = h('span', { style: 'font-size: .9rem' });
  const marks = svg('g', { class: 'demo-marks' });
  sheet.overlay.append(marks);
  const n = (keys: Iterable<string>) => isoLines(keys).length;
  const check = () => {
    const g = gradeIso(exp, drawnLines(sheet!.getDrawing()), { gradeHidden: hiddenCheck.checked });
    drawIsoMarks(marks, g, missingCheck.checked, sheet!.point, 40);
    const parts = g.correct
      ? ['✔ Correcto']
      : g.empty
        ? ['Todavía no has dibujado nada']
        : [
            `Sobran ${n(g.extra)}`,
            `faltan ${n(g.missing)}`,
            ...(g.gradeHidden ? [`faltan ocultas ${n(g.missingHidden)}`] : []),
            `tipo equivocado ${n(g.wrongStyle)}`,
            ...(g.joints.length ? ['· hay líneas de unión entre bloques'] : []),
            ...(g.variant === 'other-side' ? ['· parece dibujada desde el otro lado'] : []),
          ];
    result.textContent = parts.join(', ');
  };
  missingCheck.addEventListener('change', check);
  app.replaceChildren(
    h(
      'div',
      { class: 'screen' },
      h('div', { class: 'toolbar', style: 'padding: 8px 14px; gap: 12px' }, h('strong', {}, 'Prueba de la hoja isométrica'), select, sideSel, h('label', {}, sol, ' Mostrar la solución debajo')),
      h(
        'div',
        { class: 'toolbar', style: 'padding: 4px 14px; gap: 12px' },
        h('button', { class: 'tool primary', type: 'button', onclick: check }, '✓ Corregir'),
        h('label', {}, hiddenCheck, ' Corregir también las ocultas'),
        h('label', {}, missingCheck, ' Mostrar lo que falta'),
        result,
      ),
      h('div', { class: 'split split-sheet' }, h('section', { class: 'pane pane-sheet' }, sheet.element), h('section', { class: 'pane' }, views)),
    ),
  );
}

const params = new URLSearchParams(location.search);
render(Number(params.get('i') ?? 1), (params.get('side') as ProfileSide) ?? 'left', params.has('sol'));
