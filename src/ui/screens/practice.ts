/** Free practice: build a piece and see its computed views (no grading). */
import { type Piece, DEFAULT_SIZE, countFilled, createPiece, isConnected } from '../../core/piece';
import type { ExerciseMode } from '../../core/share/exercise';
import { DEFAULT_PROFILE, type ProfileSide, computeViews } from '../../core/views';
import { t } from '../../i18n';
import { h } from '../dom';
import { Editor3D } from '../editor3d/Editor3D';
import { gridSizeFields } from '../gridSize';
import { renderViewsSheet } from '../viewSheet';
import type { Navigator, Screen } from './screen';

/** Kept while the app is open, so coming back from a practice exercise restores the piece. */
let savedPiece: Piece | null = null;
let savedSide: ProfileSide = DEFAULT_PROFILE;

export function practiceScreen(nav: Navigator): Screen {
  let piece = savedPiece ?? createPiece(DEFAULT_SIZE, DEFAULT_SIZE, DEFAULT_SIZE);
  let showHidden = false;
  let side = savedSide;

  const sheetHost = h('div', { class: 'sheet-host' });
  const status = h('p', { class: 'status', role: 'status' });

  const editor = new Editor3D(piece, {
    editable: true,
    profileSide: side,
    onChange: (p) => {
      piece = p;
      savedPiece = p;
      updateViews();
    },
  });

  const tryAs = (mode: ExerciseMode, iso = false) =>
    // With "show hidden edges" on, the drawing exercises also grade them.
    nav.goExercise(
      () => ({
        title: t.practice.title,
        mode,
        piece,
        ...((mode === 'toViews' || iso) && showHidden ? { gradeHidden: true } : {}),
        // ... and the views shown in "views to 3D" include them.
        ...(mode === 'toPiece' && showHidden ? { viewsHidden: true } : {}),
        ...(side !== DEFAULT_PROFILE ? { profileSide: side } : {}),
        // The perspective is seen from the side of the profile chosen here.
        ...(iso ? { answer: 'iso' as const, ...(side !== DEFAULT_PROFILE ? { isoSide: side } : {}) } : {}),
      }),
      { label: () => t.practice.backToPractice, go: () => nav.goPractice() },
    );
  const drawButton = h('button', { class: 'tool', type: 'button', title: t.practice.drawViewsTitle, onclick: () => tryAs('toViews') }, '✎ ', t.practice.drawViews);
  const buildButton = h('button', { class: 'tool', type: 'button', title: t.practice.buildFromViewsTitle, onclick: () => tryAs('toPiece') }, '⧉ ', t.practice.buildFromViews);
  const isoButton = h('button', { class: 'tool', type: 'button', title: t.practice.drawIsoTitle, onclick: () => tryAs('toPiece', true) }, '⬡ ', t.practice.drawIso);

  function updateViews(): void {
    sheetHost.replaceChildren(renderViewsSheet(piece, computeViews(piece, side), { showHidden }));
    const n = countFilled(piece);
    drawButton.disabled = n === 0;
    buildButton.disabled = n === 0;
    isoButton.disabled = n === 0;
    status.replaceChildren(
      n === 0 ? t.practice.empty : t.practice.cells(n),
      n > 0 && !isConnected(piece) ? h('span', { class: 'warning' }, ' ⚠ ', t.practice.disconnected) : '',
    );
  }

  const hiddenToggle = h('input', { type: 'checkbox' });
  hiddenToggle.addEventListener('change', () => {
    showHidden = hiddenToggle.checked;
    updateViews();
  });

  const sideSelect = h(
    'select',
    { class: 'select-input' },
    ...(['left', 'right'] as const).map((s) => h('option', { value: s, selected: s === side }, t.views[s])),
  );
  sideSelect.addEventListener('change', () => {
    side = sideSelect.value as ProfileSide;
    savedSide = side;
    editor.setProfileSide(side);
    updateViews();
  });

  const element = h(
    'div',
    { class: 'screen practice' },
    h(
      'header',
      { class: 'topbar' },
      h('button', { class: 'link-button', type: 'button', onclick: () => nav.goHome() }, h('span', { class: 'back-arrow', 'aria-hidden': 'true' }, '←'), ' ', t.common.back),
      h('h1', {}, t.practice.title),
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
          h('h2', {}, t.practice.views),
          h('label', { class: 'check' }, t.profileSide.label, ' ', sideSelect),
          h('label', { class: 'check' }, hiddenToggle, ' ', t.practice.showHidden),
        ),
        sheetHost,
        h('div', { class: 'pane-footer' }, status, h('div', { class: 'tool-group' }, drawButton, buildButton, isoButton)),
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
