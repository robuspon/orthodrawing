/** Free practice: build a piece and see its computed views (no grading). */
import { type Piece, DEFAULT_SIZE, countFilled, createPiece, isConnected } from '../../core/piece';
import type { ExerciseMode } from '../../core/share/exercise';
import { computeViews } from '../../core/views';
import { es } from '../../i18n/es';
import { h } from '../dom';
import { Editor3D } from '../editor3d/Editor3D';
import { gridSizeFields } from '../gridSize';
import { renderViewsSheet } from '../viewSheet';
import type { Navigator, Screen } from './screen';

/** Kept while the app is open, so coming back from a practice exercise restores the piece. */
let savedPiece: Piece | null = null;

export function practiceScreen(nav: Navigator): Screen {
  let piece = savedPiece ?? createPiece(DEFAULT_SIZE, DEFAULT_SIZE, DEFAULT_SIZE);
  let showHidden = false;

  const sheetHost = h('div', { class: 'sheet-host' });
  const status = h('p', { class: 'status', role: 'status' });

  const editor = new Editor3D(piece, {
    editable: true,
    onChange: (p) => {
      piece = p;
      savedPiece = p;
      updateViews();
    },
  });

  const tryAs = (mode: ExerciseMode) =>
    // With "show hidden edges" on, the drawing exercise also grades them.
    nav.goExercise(
      { title: es.practice.title, mode, piece, ...(mode === 'toViews' && showHidden ? { gradeHidden: true } : {}) },
      { label: es.practice.backToPractice, go: () => nav.goPractice() },
    );
  const drawButton = h('button', { class: 'tool', type: 'button', title: es.practice.drawViewsTitle, onclick: () => tryAs('toViews') }, '✎ ', es.practice.drawViews);
  const buildButton = h('button', { class: 'tool', type: 'button', title: es.practice.buildFromViewsTitle, onclick: () => tryAs('toPiece') }, '⧉ ', es.practice.buildFromViews);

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
      gridSizeFields(() => piece, (p) => editor.setPiece(p, false)),
    ),
    h(
      'div',
      { class: 'split' },
      h('section', { class: 'pane pane-3d' }, editor.element),
      h(
        'section',
        { class: 'pane pane-views' },
        h(
          'div',
          { class: 'pane-header' },
          h('h2', {}, es.practice.views),
          h('label', { class: 'check' }, hiddenToggle, ' ', es.practice.showHidden),
        ),
        sheetHost,
        h('div', { class: 'pane-footer' }, status, h('div', { class: 'tool-group' }, drawButton, buildButton)),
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
