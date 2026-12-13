/** Teacher mode: design a piece, choose the exercise type and share it (link or file). */
import { type Piece, DEFAULT_SIZE, countFilled, createPiece, isConnected } from '../../core/piece';
import { HASH_PREFIX, encodeExercise, exerciseToFile, slug } from '../../core/share/codec';
import { DEFAULT_ROTATION, type Exercise, type ExerciseMode, MAX_TITLE_LENGTH, type RotationMode } from '../../core/share/exercise';
import { DEFAULT_PROFILE, type ProfileSide, computeViews } from '../../core/views';
import { t } from '../../i18n';
import { h } from '../dom';
import { Editor3D } from '../editor3d/Editor3D';
import { downloadText } from '../download';
import { gridSizeFields } from '../gridSize';
import { renderViewsSheet } from '../viewSheet';
import type { Navigator, Screen } from './screen';

interface Draft {
  title: string;
  mode: ExerciseMode;
  piece: Piece;
  /** "3D to views" only. */
  gradeHidden: boolean;
  /** "3D to views" only. */
  rotation: RotationMode;
  profileSide: ProfileSide;
}

/** Draft kept in memory while the app is open (e.g. while trying the exercise). */
let draft: Draft = { title: '', mode: 'toViews', piece: createPiece(DEFAULT_SIZE, DEFAULT_SIZE, DEFAULT_SIZE), gradeHidden: false, rotation: DEFAULT_ROTATION, profileSide: DEFAULT_PROFILE };

/** Problems that prevent publishing, as user-facing messages. */
function problems(d: Draft): string[] {
  const out: string[] = [];
  if (!d.title.trim()) out.push(t.create.needTitle);
  if (countFilled(d.piece) === 0) out.push(t.create.needPiece);
  else if (!isConnected(d.piece)) out.push(t.create.needConnected);
  return out;
}

export function shareLink(code: string): string {
  return `${location.href.split('#')[0]}${HASH_PREFIX}${code}`;
}

export function createScreen(nav: Navigator): Screen {
  const sheetHost = h('div', { class: 'sheet-host' });
  const problemList = h('ul', { class: 'problems', 'aria-live': 'polite' });
  const linkInput = h('input', { type: 'text', readonly: true, class: 'link-output', 'aria-label': t.create.linkLabel });
  const linkMsg = h('p', { class: 'link-msg', role: 'status' });
  const linkBox = h('div', { class: 'link-box', hidden: true }, linkInput, linkMsg);

  const editor = new Editor3D(draft.piece, {
    editable: true,
    profileSide: draft.profileSide,
    onChange: (p) => {
      draft = { ...draft, piece: p };
      update();
    },
  });

  const titleInput = h('input', {
    type: 'text',
    value: draft.title,
    maxlength: MAX_TITLE_LENGTH,
    placeholder: t.create.titlePlaceholder,
    class: 'text-input',
    id: 'exercise-title',
  });
  titleInput.addEventListener('input', () => {
    draft = { ...draft, title: titleInput.value };
    update();
  });

  const modeOption = (mode: ExerciseMode, label: string, desc: string) => {
    const radio = h('input', { type: 'radio', name: 'exercise-mode', value: mode, checked: draft.mode === mode });
    radio.addEventListener('change', () => {
      draft = { ...draft, mode };
      update();
    });
    return h('label', { class: 'mode-option' }, radio, h('span', {}, h('strong', {}, label), h('span', { class: 'mode-desc' }, desc)));
  };

  const hiddenCheck = h('input', { type: 'checkbox', checked: draft.gradeHidden, id: 'grade-hidden' });
  hiddenCheck.addEventListener('change', () => {
    draft = { ...draft, gradeHidden: hiddenCheck.checked };
    update();
  });
  const hiddenOption = h(
    'label',
    { class: 'mode-option sub-option', for: 'grade-hidden' },
    hiddenCheck,
    h('span', {}, h('strong', {}, t.create.gradeHidden), h('span', { class: 'mode-desc' }, t.create.gradeHiddenDesc)),
  );

  const rotationChoice = (rotation: RotationMode, label: string, desc: string) => {
    const radio = h('input', { type: 'radio', name: 'rotation', value: rotation, checked: draft.rotation === rotation });
    radio.addEventListener('change', () => {
      draft = { ...draft, rotation };
      update();
    });
    return h('label', { class: 'rotation-choice' }, radio, h('span', {}, h('strong', {}, label), h('span', { class: 'mode-desc' }, desc)));
  };
  const rotationOption = h(
    'fieldset',
    { class: 'sub-option rotation-field' },
    h('legend', {}, t.create.rotation),
    rotationChoice('limited', t.create.rotationLimited, t.create.rotationLimitedDesc),
    rotationChoice('none', t.create.rotationNone, t.create.rotationNoneDesc),
    rotationChoice('free', t.create.rotationFree, t.create.rotationFreeDesc),
  );

  const sideOption = (side: ProfileSide) => {
    const radio = h('input', { type: 'radio', name: 'profile-side', value: side, checked: draft.profileSide === side });
    radio.addEventListener('change', () => {
      draft = { ...draft, profileSide: side };
      editor.setProfileSide(side);
      update();
    });
    return h('label', { class: 'mode-option side-option' }, radio, h('strong', {}, t.views[side]));
  };

  const tryBtn = h('button', { class: 'tool', type: 'button', onclick: () => tryIt() }, '▶ ', t.create.tryIt);
  const copyBtn = h('button', { class: 'tool primary', type: 'button', onclick: () => void copyLink() }, '🔗 ', t.create.copyLink);
  const downloadBtn = h('button', { class: 'tool', type: 'button', onclick: () => void download() }, '⬇ ', t.create.download);

  function exercise(): Exercise {
    const ex: Exercise = { title: draft.title.trim(), mode: draft.mode, piece: draft.piece };
    if (draft.mode === 'toViews' && draft.gradeHidden) ex.gradeHidden = true;
    if (draft.mode === 'toViews' && draft.rotation !== DEFAULT_ROTATION) ex.rotation = draft.rotation;
    if (draft.profileSide !== DEFAULT_PROFILE) ex.profileSide = draft.profileSide;
    return ex;
  }

  function update(): void {
    const showHidden = draft.mode === 'toViews' && draft.gradeHidden;
    sheetHost.replaceChildren(renderViewsSheet(draft.piece, computeViews(draft.piece, draft.profileSide), { showHidden }));
    hiddenOption.hidden = draft.mode !== 'toViews';
    rotationOption.hidden = draft.mode !== 'toViews';
    const errs = problems(draft);
    problemList.replaceChildren(...errs.map((m) => h('li', {}, '⚠ ', m)));
    for (const b of [tryBtn, copyBtn, downloadBtn]) b.disabled = errs.length > 0;
    linkBox.hidden = true;
  }

  function tryIt(): void {
    nav.goExercise(exercise(), { label: () => t.common.backToEditor, go: () => nav.goCreate() });
  }

  async function copyLink(): Promise<void> {
    const link = shareLink(await encodeExercise(exercise()));
    linkInput.value = link;
    linkBox.hidden = false;
    try {
      await navigator.clipboard.writeText(link);
      linkMsg.textContent = t.create.copied;
    } catch {
      linkInput.select();
      linkMsg.textContent = t.create.copyManually;
    }
  }

  async function download(): Promise<void> {
    const ex = exercise();
    downloadText(await exerciseToFile(ex), `${t.files.exercise}_${slug(ex.title, t.files.exercise)}.json`, 'application/json');
  }

  const element = h(
    'div',
    { class: 'screen create' },
    h(
      'header',
      { class: 'topbar' },
      h('button', { class: 'link-button', type: 'button', onclick: () => nav.goHome() }, h('span', { class: 'back-arrow', 'aria-hidden': 'true' }, '←'), ' ', t.common.back),
      h('h1', {}, t.create.title),
      gridSizeFields(() => draft.piece, (p) => editor.setPiece(p, false)),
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
          { class: 'pane-scroll' },
          h(
            'div',
            { class: 'form' },
            h('label', { class: 'field-label', for: 'exercise-title' }, t.create.exerciseTitle),
            titleInput,
            h(
              'fieldset',
              { class: 'mode-field' },
              h('legend', { class: 'field-label' }, t.create.mode),
              modeOption('toViews', t.create.modeToViews, t.create.modeToViewsDesc),
              hiddenOption,
              rotationOption,
              modeOption('toPiece', t.create.modeToPiece, t.create.modeToPieceDesc),
            ),
            h(
              'fieldset',
              { class: 'mode-field profile-field' },
              h('legend', { class: 'field-label' }, t.profileSide.exercise),
              h('div', { class: 'inline-options' }, sideOption('left'), sideOption('right')),
            ),
          ),
          h('h2', { class: 'section-title' }, t.create.preview),
          sheetHost,
          problemList,
          h('div', { class: 'actions' }, tryBtn, downloadBtn, copyBtn),
          linkBox,
          location.protocol === 'file:' && h('p', { class: 'note' }, 'ℹ ', t.create.fileProtocolNote),
          h('p', { class: 'note' }, t.create.obfuscationNote),
        ),
      ),
    ),
  );
  update();

  return {
    element,
    dispose: () => {
      editor.dispose();
      element.remove();
    },
  };
}
