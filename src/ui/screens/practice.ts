/** Free practice: build a piece and see its computed views (no grading). */
import { resizePiece } from '../../core/editRules';
import { DEFAULT_SIZE, MAX_SIZE, MIN_SIZE, countFilled, createPiece, isConnected } from '../../core/piece';
import { computeViews } from '../../core/views';
import { es } from '../../i18n/es';
import { h } from '../dom';
import { Editor3D } from '../editor3d/Editor3D';
import { renderViewsSheet } from '../viewSheet';
import type { Navigator, Screen } from './screen';

export function practiceScreen(nav: Navigator): Screen {
  let piece = createPiece(DEFAULT_SIZE, DEFAULT_SIZE, DEFAULT_SIZE);
  let showHidden = false;

  const sheetHost = h('div', { class: 'sheet-host' });
  const status = h('p', { class: 'status', role: 'status' });

  const editor = new Editor3D(piece, {
    editable: true,
    onChange: (p) => {
      piece = p;
      updateViews();
    },
  });

  function updateViews(): void {
    sheetHost.replaceChildren(renderViewsSheet(piece, computeViews(piece), { showHidden }));
    const n = countFilled(piece);
    drawButton.disabled = n === 0;
    buildButton.disabled = n === 0;
    status.replaceChildren(
      n === 0 ? es.practice.empty : es.practice.cells(n),
      n > 0 && !isConnected(piece) ? h('span', { class: 'warning' }, ' ⚠ ', es.practice.disconnected) : '',
    );
  }

  const sizeSelect = (label: string, value: number, axis: 0 | 1 | 2) => {
    const sel = h('select', { 'aria-label': label });
    for (let i = MIN_SIZE; i <= MAX_SIZE; i++) sel.append(h('option', { value: i, selected: i === value }, String(i)));
    sel.addEventListener('change', () => {
      const dims: [number, number, number] = [piece.nx, piece.ny, piece.nz];
      dims[axis] = Number(sel.value);
      const { piece: next, dropped } = resizePiece(piece, dims[0], dims[1], dims[2], createPiece);
      if (dropped > 0 && !window.confirm(es.practice.resizeConfirm(dropped))) {
        sel.value = String([piece.nx, piece.ny, piece.nz][axis]);
        return;
      }
      editor.setPiece(next, false);
    });
    return h('label', { class: 'size-field' }, h('span', {}, label), sel);
  };

  const drawButton = h(
    'button',
    { class: 'tool', type: 'button', title: es.practice.drawViewsTitle, onclick: () => nav.goDrawViews(piece, es.practice.title) },
    '✎ ',
    es.practice.drawViews,
  );

  const buildButton = h(
    'button',
    { class: 'tool', type: 'button', title: es.practice.buildFromViewsTitle, onclick: () => nav.goBuildFromViews(piece, es.practice.title) },
    '⧉ ',
    es.practice.buildFromViews,
  );

  const hiddenToggle = h('input', { type: 'checkbox' });
  hiddenToggle.addEventListener('change', () => {
    showHidden = hiddenToggle.checked;
    updateViews();
  });

  const element = h(
    'div',
    { class: 'screen practice' },
    h(
      'header',
      { class: 'topbar' },
      h('button', { class: 'link-button', type: 'button', onclick: () => nav.goHome() }, '← ', es.common.back),
      h('h1', {}, es.practice.title),
      h(
        'div',
        { class: 'size-fields', role: 'group', 'aria-label': es.practice.gridSize },
        h('span', { class: 'tool-label' }, es.practice.gridSize),
        sizeSelect(es.practice.width, piece.nx, 0),
        sizeSelect(es.practice.depth, piece.ny, 1),
        sizeSelect(es.practice.height, piece.nz, 2),
      ),
    ),
    h(
      'div',
      { class: 'split' },
      h('section', { class: 'pane pane-3d' }, editor.element),
      h(
        'section',
        { class: 'pane pane-views' },
        h('div', { class: 'pane-header' }, h('h2', {}, es.practice.views), h('div', { class: 'tool-group' }, h('label', { class: 'check' }, hiddenToggle, ' ', es.practice.showHidden), drawButton, buildButton)),
        sheetHost,
        status,
      ),
    ),
  );
  updateViews();

  return {
    element,
    dispose: () => {
      editor.dispose();
      element.remove();
    },
  };
}
