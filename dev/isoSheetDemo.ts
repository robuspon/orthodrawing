/**
 * Development-only page (npm run dev → /dev/iso-sheet.html): the isometric
 * drawing sheet next to the views of a sample piece, to try drawing a
 * perspective with a mouse or touchpad. Not part of the build.
 */
import '../src/styles.css';
import { ISO_SHEET_MARGIN, createDrawing, isoSheetSizeFor } from '../src/core/drawing';
import { FINE, type IsoSet, translateIso } from '../src/core/iso/isoLattice';
import { computeIsoView } from '../src/core/iso/isoView';
import { cropToContent, type Piece } from '../src/core/piece';
import { SAMPLES } from '../src/core/samples';
import { type ProfileSide, computeViews } from '../src/core/views';
import { h, svg } from '../src/ui/dom';
import { Sheet2D } from '../src/ui/sheet2d/Sheet2D';
import { renderViewsSheet } from '../src/ui/viewSheet';

const app = document.getElementById('app')!;
let sheet: Sheet2D | null = null;

/** Moves the perspective so that it sits inside the sheet margin (lattice shift of matching parity). */
function placeOnSheet(sets: IsoSet[]): IsoSet[] {
  const all = sets.flatMap((s) => [...s]);
  if (all.length === 0) return sets;
  // Columns d = p − q and rows s = p + q of the fine nodes, at whole-lattice steps.
  let minD = Infinity;
  let minS = Infinity;
  for (const k of all) {
    const [p, q] = k.split(',').map(Number);
    minD = Math.min(minD, p - q);
    minS = Math.min(minS, p + q);
  }
  const dd = ISO_SHEET_MARGIN - Math.floor(minD / FINE);
  let ds = 2 * ISO_SHEET_MARGIN - Math.floor(minS / FINE);
  if ((dd + ds) % 2 !== 0) ds += 1;
  const dp = ((ds + dd) / 2) * FINE;
  const dq = ((ds - dd) / 2) * FINE;
  return sets.map((s) => translateIso(s, dp, dq));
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
  app.replaceChildren(
    h(
      'div',
      { class: 'screen' },
      h('div', { class: 'toolbar', style: 'padding: 8px 14px; gap: 12px' }, h('strong', {}, 'Prueba de la hoja isométrica'), select, sideSel, h('label', {}, sol, ' Mostrar la solución debajo')),
      h('div', { class: 'split split-sheet' }, h('section', { class: 'pane pane-sheet' }, sheet.element), h('section', { class: 'pane' }, views)),
    ),
  );
}

const params = new URLSearchParams(location.search);
render(Number(params.get('i') ?? 1), (params.get('side') as ProfileSide) ?? 'left', params.has('sol'));
