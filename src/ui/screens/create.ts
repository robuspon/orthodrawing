/** Teacher mode: design a piece, choose the exercise type and share it (link or file). */
import { type Piece, DEFAULT_SIZE, countFilled, createPiece, isConnected } from '../../core/piece';
import { HASH_PREFIX, encodeExercise, exerciseToFile, slug } from '../../core/share/codec';
import { findAmbiguousPiece } from '../../core/iso/ambiguity';
import type { IsoKey } from '../../core/iso/isoLattice';
import { computeIsoView, edgeOnRamps } from '../../core/iso/isoView';
import { type AnswerMode, DEFAULT_ROTATION, type Exercise, type ExerciseMode, MAX_TITLE_LENGTH, type RotationMode } from '../../core/share/exercise';
import { DEFAULT_PROFILE, type ProfileSide, computeViews, otherSide } from '../../core/views';
import { t } from '../../i18n';
import { h } from '../dom';
import { Editor3D } from '../editor3d/Editor3D';
import { downloadText } from '../download';
import { isoPerspectiveSvg } from '../gradeResults';
import { gridSizeFields } from '../gridSize';
import { renderViewsSheet } from '../viewSheet';
import type { Navigator, Screen } from './screen';

interface Draft {
  title: string;
  mode: ExerciseMode;
  piece: Piece;
  /** "3D to views" and isometric answers. */
  gradeHidden: boolean;
  /** "3D to views" only. */
  rotation: RotationMode;
  profileSide: ProfileSide;
  /** "Views to 3D" only. */
  answer: AnswerMode;
  /** Isometric answers only. */
  isoSide: ProfileSide;
  /** "Views to 3D" only: hidden edges shown in the views. */
  viewsHidden: boolean;
}

/** Draft kept in memory while the app is open (e.g. while trying the exercise). */
let draft: Draft = {
  title: '',
  mode: 'toViews',
  piece: createPiece(DEFAULT_SIZE, DEFAULT_SIZE, DEFAULT_SIZE),
  gradeHidden: false,
  rotation: DEFAULT_ROTATION,
  profileSide: DEFAULT_PROFILE,
  answer: 'blocks',
  isoSide: DEFAULT_PROFILE,
  viewsHidden: false,
};

const isIso = (d: Draft) => d.mode === 'toPiece' && d.answer === 'iso';

/** Preview tab shown with isometric answers (kept while the app is open). */
let previewTab: 'views' | 'iso' = 'views';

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
  const isoHost = h('div', { class: 'sheet-host iso-host' });
  // Previews: a title with views only; tabs (views / perspective) with isometric answers.
  const previewTitle = h('h2', { class: 'section-title' }, t.create.preview);
  const tabButton = (tab: 'views' | 'iso', label: string) =>
    h('button', { type: 'button', role: 'tab', class: 'preview-tab', onclick: () => { previewTab = tab; showTab(); } }, label);
  const viewsTab = tabButton('views', t.create.tabViews);
  const isoTab = tabButton('iso', t.create.tabIso);
  const isoTabMark = h('span', { class: 'tab-warning', 'aria-hidden': 'true' }, ' ⚠');
  isoTab.append(isoTabMark);
  const previewTabs = h('div', { class: 'preview-tabs', role: 'tablist' }, viewsTab, isoTab);
  // Warning when the views also fit another piece with a different perspective.
  const ambiguityNote = h('div', { class: 'ambiguity-note', role: 'status' });
  ambiguityNote.hidden = true;
  // Short version in the action bar, which is always in sight.
  const ambiguityHint = h('button', { type: 'button', class: 'link-button ambiguity-hint', onclick: () => { previewTab = 'iso'; showTab(); previewTabs.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, `⚠ ${t.create.isoAmbiguousShort}`);
  ambiguityHint.hidden = true;
  let ambiguous = false;
  let ambiguityTimer: ReturnType<typeof setTimeout> | undefined;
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

  // The same option appears under "3D to views" and under the isometric answer.
  const hiddenChecks: HTMLInputElement[] = [];
  const hiddenOptionFor = (id: string) => {
    const check = h('input', { type: 'checkbox', checked: draft.gradeHidden, id });
    check.addEventListener('change', () => {
      draft = { ...draft, gradeHidden: check.checked };
      update();
    });
    hiddenChecks.push(check);
    return h(
      'label',
      { class: 'mode-option sub-option', for: id },
      check,
      h('span', {}, h('strong', {}, t.create.gradeHidden), h('span', { class: 'mode-desc' }, t.create.gradeHiddenDesc)),
    );
  };
  const hiddenOption = hiddenOptionFor('grade-hidden');

  const viewsHiddenCheck = h('input', { type: 'checkbox', checked: draft.viewsHidden, id: 'views-hidden' });
  viewsHiddenCheck.addEventListener('change', () => {
    draft = { ...draft, viewsHidden: viewsHiddenCheck.checked };
    update();
  });
  const viewsHiddenOption = h(
    'label',
    { class: 'mode-option sub-option', for: 'views-hidden' },
    viewsHiddenCheck,
    h('span', {}, h('strong', {}, t.create.viewsHidden), h('span', { class: 'mode-desc' }, t.create.viewsHiddenDesc)),
  );

  const answerChoice = (answer: AnswerMode, label: string, desc: string) => {
    const radio = h('input', { type: 'radio', name: 'answer', value: answer, checked: draft.answer === answer });
    radio.addEventListener('change', () => {
      draft = { ...draft, answer };
      update();
    });
    return h('label', { class: 'rotation-choice' }, radio, h('span', {}, h('strong', {}, label), h('span', { class: 'mode-desc' }, desc)));
  };
  const answerOption = h(
    'fieldset',
    { class: 'sub-option rotation-field' },
    h('legend', {}, t.create.answer),
    answerChoice('blocks', t.create.answerBlocks, t.create.answerBlocksDesc),
    answerChoice('iso', t.create.answerIso, t.create.answerIsoDesc),
  );
  const isoHiddenOption = hiddenOptionFor('grade-hidden-iso');
  const isoSideChoice = (side: ProfileSide, label: string) => {
    const radio = h('input', { type: 'radio', name: 'iso-side', value: side, checked: draft.isoSide === side });
    radio.addEventListener('change', () => {
      draft = { ...draft, isoSide: side };
      update();
    });
    return h('label', { class: 'mode-option side-option' }, radio, h('strong', {}, label));
  };
  const edgeOnNote = h('p', { class: 'note warning-note', role: 'status' });
  const isoSideOption = h(
    'fieldset',
    { class: 'sub-option rotation-field' },
    h('legend', {}, t.create.isoSide),
    h('div', { class: 'inline-options' }, isoSideChoice('left', t.create.isoLeft), isoSideChoice('right', t.create.isoRight)),
    edgeOnNote,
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
    if ((draft.mode === 'toViews' || isIso(draft)) && draft.gradeHidden) ex.gradeHidden = true;
    if (draft.mode === 'toViews' && draft.rotation !== DEFAULT_ROTATION) ex.rotation = draft.rotation;
    if (draft.profileSide !== DEFAULT_PROFILE) ex.profileSide = draft.profileSide;
    if (isIso(draft)) {
      ex.answer = 'iso';
      if (draft.isoSide !== DEFAULT_PROFILE) ex.isoSide = draft.isoSide;
    }
    if (draft.mode === 'toPiece' && draft.viewsHidden) ex.viewsHidden = true;
    return ex;
  }

  function update(): void {
    const showHidden = draft.mode === 'toViews' ? draft.gradeHidden : draft.viewsHidden;
    sheetHost.replaceChildren(renderViewsSheet(draft.piece, computeViews(draft.piece, draft.profileSide), { showHidden }));
    hiddenOption.hidden = draft.mode !== 'toViews';
    rotationOption.hidden = draft.mode !== 'toViews';
    answerOption.hidden = draft.mode !== 'toPiece';
    viewsHiddenOption.hidden = draft.mode !== 'toPiece';
    const iso = isIso(draft);
    isoHiddenOption.hidden = !iso;
    isoSideOption.hidden = !iso;
    for (const c of hiddenChecks) c.checked = draft.gradeHidden;
    if (iso) {
      const filled = countFilled(draft.piece) > 0;
      const v = filled ? computeIsoView(draft.piece, draft.isoSide) : null;
      isoHost.replaceChildren(...(v ? [isoPerspectiveSvg(v.visible, v.hidden, draft.gradeHidden, t.create.isoPreview)] : []));
      // Ramps seen edge-on show as lines: tell the teacher, and whether the other side is better.
      const here = filled ? edgeOnRamps(draft.piece, draft.isoSide) : 0;
      const there = filled ? edgeOnRamps(draft.piece, otherSide(draft.isoSide)) : 0;
      edgeOnNote.textContent = here ? `⚠ ${t.create.isoEdgeOn(here)}${there < here ? ` ${t.create.isoEdgeOnOther}` : ''}` : '';
      edgeOnNote.hidden = !here;
    }
    // The search takes a moment on big pieces: run it once editing pauses.
    clearTimeout(ambiguityTimer);
    setAmbiguous(false);
    if (iso && countFilled(draft.piece) > 0 && isConnected(draft.piece)) ambiguityTimer = setTimeout(checkAmbiguity, 300);
    showTab();
    const errs = problems(draft);
    problemList.replaceChildren(...errs.map((m) => h('li', {}, '⚠ ', m)));
    for (const b of [tryBtn, copyBtn, downloadBtn]) b.disabled = errs.length > 0;
    linkBox.hidden = true;
  }

  function showTab(): void {
    const iso = isIso(draft);
    const tab = iso ? previewTab : 'views';
    previewTitle.hidden = iso;
    previewTabs.hidden = !iso;
    viewsTab.setAttribute('aria-selected', String(tab === 'views'));
    isoTab.setAttribute('aria-selected', String(tab === 'iso'));
    sheetHost.hidden = tab !== 'views';
    isoHost.hidden = tab !== 'iso';
    ambiguityNote.hidden = tab !== 'iso' || !ambiguous;
    ambiguityHint.hidden = !iso || !ambiguous || tab === 'iso';
    isoTabMark.hidden = !iso || !(ambiguous || !edgeOnNote.hidden);
  }

  function setAmbiguous(on: boolean): void {
    ambiguous = on;
    if (!on) ambiguityNote.replaceChildren();
    showTab();
  }

  function checkAmbiguity(): void {
    const { piece, profileSide, isoSide, gradeHidden, viewsHidden } = draft;
    const amb = findAmbiguousPiece(piece, profileSide, isoSide, gradeHidden, viewsHidden);
    if (!amb) return;
    const otherFine = !findAmbiguousPiece(piece, profileSide, otherSide(isoSide), gradeHidden, viewsHidden);
    // Both pieces share the cropped grid, so their perspectives use the same coordinates.
    const mine = computeIsoView(amb.base, isoSide);
    const alt = computeIsoView(amb.alternative, isoSide);
    // Each drawing marks in orange the lines it has and the other lacks.
    const diff = (a: typeof mine, b: typeof mine): Set<IsoKey> => {
      const out = new Set([...a.visible].filter((k) => !b.visible.has(k)));
      for (const k of a.hidden) if (!b.visible.has(k) && !b.hidden.has(k)) out.add(k);
      return out;
    };
    const what = amb.from === 0 ? t.create.isoAltAdded : amb.to === 0 ? t.create.isoAltRemoved : t.create.isoAltChanged;
    const figure = (v: typeof mine, other: typeof mine, caption: Node) =>
      h('figure', {}, isoPerspectiveSvg(v.visible, v.hidden, true, caption.textContent ?? '', diff(v, other)), h('figcaption', {}, caption));
    ambiguityNote.replaceChildren(
      h('p', { class: 'note warning-note' }, `⚠ ${t.create.isoAmbiguous}${otherFine ? ` ${t.create.isoAmbiguousOther}` : ''}`),
      h(
        'div',
        { class: 'ambiguity-compare' },
        figure(mine, alt, h('strong', {}, t.create.isoAmbiguousMine)),
        figure(alt, mine, h('span', {}, h('strong', {}, t.create.isoAmbiguousAlt), h('br'), what)),
      ),
      h('p', { class: 'ambiguity-legend' }, t.create.isoAltLegend),
    );
    setAmbiguous(true);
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
              viewsHiddenOption,
              answerOption,
              isoHiddenOption,
              isoSideOption,
            ),
            h(
              'fieldset',
              { class: 'mode-field profile-field' },
              h('legend', { class: 'field-label' }, t.profileSide.exercise),
              h('div', { class: 'inline-options' }, sideOption('left'), sideOption('right')),
            ),
          ),
          previewTitle,
          previewTabs,
          sheetHost,
          isoHost,
          ambiguityNote,
          location.protocol === 'file:' && h('p', { class: 'note' }, 'ℹ ', t.create.fileProtocolNote),
          h('p', { class: 'note' }, t.create.obfuscationNote),
        ),
        // Always in sight: what is missing before publishing, and the actions.
        h('div', { class: 'create-footer' }, problemList, ambiguityHint, h('div', { class: 'actions' }, tryBtn, downloadBtn, copyBtn), linkBox),
      ),
    ),
  );
  update();

  return {
    element,
    dispose: () => {
      clearTimeout(ambiguityTimer);
      editor.dispose();
      element.remove();
    },
  };
}
