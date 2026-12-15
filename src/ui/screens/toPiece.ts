/** Exercise "from views to 3D": the student builds a piece that has the given views. */
import { type ToPieceGrade, gradeToPiece, targetViews } from '../../core/grading/gradeToPiece';
import { countFilled, createPiece, isConnected } from '../../core/piece';
import { type Exercise, viewsShowHidden } from '../../core/share/exercise';
import { DEFAULT_PROFILE, VIEW_KINDS, type ViewKind, computeViews } from '../../core/views';
import { t } from '../../i18n';
import { h } from '../dom';
import { Editor3D } from '../editor3d/Editor3D';
import { compareViewSvg, legend, plainViewSvg, summaryChips } from '../gradeResults';
import { viewName } from '../viewNames';
import { renderViewsSheet } from '../viewSheet';
import { exportPdf } from '../pdfExport';
import { exerciseHeader, guardLeaving } from './exerciseHeader';
import type { BackTarget, Screen } from './screen';

export interface ToPieceState {
  grade: ToPieceGrade | null;
  corrections: number;
  editor: Editor3D;
}

export function toPieceScreen(ex: Exercise, back: BackTarget | null, onState?: (s: ToPieceState) => void): Screen {
  const target = ex.piece;
  const side = ex.profileSide ?? DEFAULT_PROFILE;
  const name = (k: ViewKind) => viewName(k, side);
  const targets = targetViews(target, side);
  // Hidden edges in the views: shown dashed, and the student's piece must have them too.
  const withHidden = viewsShowHidden(ex);
  let grade: ToPieceGrade | null = null;
  let corrections = 0;
  let stale = false;

  const editor = new Editor3D(createPiece(target.nx, target.ny, target.nz), {
    editable: true,
    profileSide: side,
    onChange: () => {
      if (grade) {
        stale = true;
        render();
      }
    },
  });

  const isDirty = () => countFilled(editor.getPiece()) > 0;
  const unguard = guardLeaving(isDirty);

  const missingToggle = h('input', { type: 'checkbox', disabled: true });
  missingToggle.addEventListener('change', () => render());
  const counter = h('span', { class: 'counter', 'aria-live': 'polite' });
  const checkBtn = h('button', { class: 'tool primary', type: 'button', onclick: () => check() }, '✓ ', t.grade.check);
  const missingLabel = h('label', { class: 'check' }, missingToggle, ' ', t.grade.showMissing);
  // Summary (chips, counter, messages): fixed-height area under the header, reserved from the start,
  // so it is visible without scrolling and the header buttons never move.
  const summaryArea = h('div', { class: 'results-area', 'data-placeholder': t.grade.placeholder });
  // Detail (target view / your piece's view), below the target views.
  const details = h('div', { class: 'to-piece-results' });
  const pdfBtn = h('button', { class: 'tool', type: 'button', disabled: true, title: t.pdf.needCheck, onclick: () => void pdf() }, '⬇ ', t.pdf.download);
  let lastMessages: string[] = [];

  async function pdf(): Promise<void> {
    if (!grade || stale) return;
    const g = grade;
    await exportPdf({
      exercise: ex,
      corrections,
      summary: VIEW_KINDS.map((k) => ({ label: name(k), ok: !g.empty && g.views[k].correct })),
      messages: lastMessages,
      capture: () => editor.captureIso(900, 700),
      content: {
        kind: 'compare',
        rows: VIEW_KINDS.map((k) => ({
          label: name(k),
          ok: !g.empty && g.views[k].correct,
          target: targets[k].visible,
          student: g.views[k].student,
          extra: g.views[k].extra,
          missing: g.views[k].missing,
          ...(withHidden
            ? { targetHidden: targets[k].hidden, studentHidden: g.views[k].studentHidden, extraHidden: g.views[k].extraHidden, missingHidden: g.views[k].missingHidden }
            : {}),
        })),
      },
    });
  }

  function check(): void {
    grade = gradeToPiece(targets, editor.getPiece(), side, withHidden);
    corrections++;
    stale = false;
    missingToggle.disabled = false;
    render();
    onState?.({ grade, corrections, editor });
  }

  function render(): void {
    counter.textContent = corrections ? t.grade.corrections(corrections) : '';
    pdfBtn.disabled = !grade || stale;
    pdfBtn.title = pdfBtn.disabled ? t.pdf.needCheck : '';
    if (!grade) return;
    if (stale) {
      summaryArea.replaceChildren(h('div', { class: 'results-head' }, h('p', { class: 'stale' }, t.toPiece.stale), counter));
      details.replaceChildren();
      return;
    }
    const g = grade;
    const msgs: string[] = [];
    if (g.empty) msgs.push(t.toPiece.empty);
    else if (g.allCorrect) msgs.push(t.toPiece.congrats);
    else {
      for (const k of VIEW_KINDS) {
        const v = g.views[k];
        const counts = { extra: v.extra.length + v.extraHidden.length, missing: v.missing.length, missingHidden: v.missingHidden.length, wrongStyle: 0 };
        if (!v.correct) msgs.push(t.grade.viewErrors(name(k), counts));
      }
      if (VIEW_KINDS.some((k) => g.views[k].missing.length || g.views[k].missingHidden.length)) msgs.push(t.grade.missingHint);
    }
    const piece = editor.getPiece();
    if (!g.empty && !isConnected(piece)) msgs.push(t.practice.disconnected);
    lastMessages = msgs;

    const rows = g.empty
      ? []
      : VIEW_KINDS.map((k) => {
          const v = g.views[k];
          return h(
            'div',
            { class: 'compare-row' },
            h('div', { class: 'compare-title' }, summaryChips([{ label: name(k), ok: v.correct }])),
            h('figure', {}, plainViewSvg(targets[k].visible, `${name(k)}: ${t.toPiece.target}`, withHidden ? targets[k].hidden : []), h('figcaption', {}, t.toPiece.target)),
            h(
              'figure',
              {},
              compareViewSvg(
                targets[k].visible,
                v.student,
                v.extra,
                v.missing,
                missingToggle.checked,
                `${name(k)}: ${t.toPiece.yours}`,
                withHidden ? { target: targets[k].hidden, student: v.studentHidden, extra: v.extraHidden, missing: v.missingHidden } : undefined,
              ),
              h('figcaption', {}, t.toPiece.yours),
            ),
          );
        });
    summaryArea.replaceChildren(
      h(
        'div',
        { class: `results ${g.allCorrect ? 'results-ok' : ''}`, role: 'status' },
        h(
          'div',
          { class: 'results-head' },
          summaryChips(VIEW_KINDS.map((k) => ({ label: name(k), ok: !g.empty && g.views[k].correct }))),
          h('div', { class: 'results-tools' }, counter, !g.allCorrect && !g.empty && missingLabel),
        ),
        !g.allCorrect && !g.empty && legend({ missingHidden: withHidden }),
        h('ul', { class: 'messages' }, ...msgs.map((m) => h('li', {}, m))),
      ),
    );
    details.replaceChildren(...rows);
  }

  const element = h(
    'div',
    { class: 'screen to-piece' },
    exerciseHeader(ex, back, t.toPiece.instructions, isDirty),
    h(
      'div',
      { class: 'split' },
      h('section', { class: 'pane pane-3d', 'aria-label': t.toPiece.build }, editor.element),
      h(
        'section',
        { class: 'pane pane-views' },
        h(
          'div',
          { class: 'pane-header' },
          h('h2', {}, t.toPiece.targetViews),
          h('div', { class: 'tool-group header-actions' }, checkBtn, pdfBtn),
        ),
        summaryArea,
        h(
          'div',
          { class: 'pane-scroll' },
          h('div', { class: 'sheet-host target-sheet' }, renderViewsSheet(target, computeViews(target, side), { showHidden: withHidden })),
          details,
        ),
      ),
    ),
  );

  return {
    element,
    isDirty,
    dispose: () => {
      unguard();
      editor.dispose();
      element.remove();
    },
  };
}
