/** Grid size selectors (x, y, z), shared by free practice and exercise creation. */
import { resizePiece } from '../core/editRules';
import { type Piece, MAX_SIZE, MIN_SIZE, createPiece } from '../core/piece';
import { es } from '../i18n/es';
import { h } from './dom';

export function gridSizeFields(getPiece: () => Piece, setPiece: (p: Piece) => void): HTMLElement {
  const field = (label: string, axis: 0 | 1 | 2) => {
    const p = getPiece();
    const value = [p.nx, p.ny, p.nz][axis];
    const sel = h('select', { 'aria-label': label });
    for (let i = MIN_SIZE; i <= MAX_SIZE; i++) sel.append(h('option', { value: i, selected: i === value }, String(i)));
    sel.addEventListener('change', () => {
      const cur = getPiece();
      const dims: [number, number, number] = [cur.nx, cur.ny, cur.nz];
      dims[axis] = Number(sel.value);
      const { piece: next, dropped } = resizePiece(cur, dims[0], dims[1], dims[2], createPiece);
      if (dropped > 0 && !window.confirm(es.practice.resizeConfirm(dropped))) {
        sel.value = String([cur.nx, cur.ny, cur.nz][axis]);
        return;
      }
      setPiece(next);
    });
    return h('label', { class: 'size-field' }, h('span', {}, label), sel);
  };
  return h(
    'div',
    { class: 'size-fields', role: 'group', 'aria-label': es.practice.gridSize },
    h('span', { class: 'tool-label' }, es.practice.gridSize),
    field(es.practice.width, 0),
    field(es.practice.depth, 1),
    field(es.practice.height, 2),
  );
}
