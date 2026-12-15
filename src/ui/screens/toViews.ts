/** Exercise "from 3D to views": the student draws the three views of a given piece. */
import { createDrawing, drawnLines, sheetSizeFor } from '../../core/drawing';
import { cropToContent } from '../../core/piece';
import { expectedViews } from '../../core/grading/expected';
import { type ToViewsGrade, gradeToViews } from '../../core/grading/gradeToViews';
import { DEFAULT_ROTATION, type Exercise } from '../../core/share/exercise';
import { DEFAULT_PROFILE } from '../../core/views';
import { t } from '../../i18n';
import { h } from '../dom';
import { Editor3D } from '../editor3d/Editor3D';
import { drawMarks, hasMarks, legend, sheetMarks, summaryChips, toViewsMessages, toViewsSummary } from '../gradeResults';
import { SHEET_UNIT, Sheet2D } from '../sheet2d/Sheet2D';
import { exportPdf } from '../pdfExport';
import { exerciseHeader, guardLeaving } from './exerciseHeader';
import type { BackTarget, Screen } from './screen';

export function toViewsScreen(ex: Exercise, back: BackTarget | null): Screen {
  const piece = ex.piece;
  const side = ex.profileSide ?? DEFAULT_PROFILE;
  const expected = expectedViews(piece, side);
  const gradeHidden = !!ex.gradeHidden;
  const rotation = ex.rotation ?? DEFAULT_ROTATION;
  // Sized for the piece itself, not for the grid it was built in (a small piece in a big grid gets a small sheet).
  const { width, height } = sheetSizeFor(cropToContent(piece));
  let grade: ToViewsGrade | null = null;
  let corrections = 0;
  let stale = false;

  const sheet = new Sheet2D(createDrawing(width, height), {
    onChange: () => {
      if (!grade) return;
      stale = true;
      renderResults();
    },
  });
  // Trimmed to its bounding box so the container shows the real size of the piece.
  const viewer = new Editor3D(cropToContent(piece), { editable: false, container: true, profileSide: side, rotation });
  const isDirty = () => sheet.getDrawing().strokes.length > 0;
  const unguard = guardLeaving(isDirty);

  const missingToggle = h('input', { type: 'checkbox', disabled: true });
  missingToggle.addEventListener('change', () => renderResults());
  const counter = h('span', { class: 'counter', 'aria-live': 'polite' });
  const checkBtn = h('button', { class: 'tool primary', type: 'button', onclick: () => check() }, '✓ ', t.grade.check);
  const pdfBtn = h('button', { class: 'tool', type: 'button', disabled: true, title: t.pdf.needCheck, onclick: () => void pdf() }, '⬇ ', t.pdf.download);
  // The counter and "show missing" live in the results panel: they only matter after grading.
  const missingLabel = h('label', { class: 'check' }, missingToggle, ' ', t.grade.showMissing);
  sheet.toolbarEnd.append(checkBtn, pdfBtn);

  async function pdf(): Promise<void> {
    if (!grade || stale) return;
    const g = grade;
    await exportPdf({
      exercise: ex,
      corrections,
      summary: toViewsSummary(g),
      messages: toViewsMessages(g),
      capture: () => viewer.captureIso(900, 700),
      content: {
        kind: 'sheet',
        sheet: { width, height, drawn: drawnLines(sheet.getDrawing()), marks: sheetMarks(g), gradeHidden },
      },
    });
  }

  function check(): void {
    grade = gradeToViews(expected, drawnLines(sheet.getDrawing()), { gradeHidden, profileSide: side });
    corrections++;
    stale = false;
    missingToggle.disabled = false;
    renderResults();
  }

  function renderResults(): void {
    counter.textContent = corrections ? t.grade.corrections(corrections) : '';
    pdfBtn.disabled = !grade || stale;
    pdfBtn.title = pdfBtn.disabled ? t.pdf.needCheck : '';
    if (!grade) return;
    const g = grade;
    if (stale) {
      sheet.overlay.replaceChildren();
      sheet.banner.replaceChildren(h('div', { class: 'results-head' }, h('p', { class: 'stale' }, t.grade.stale), counter));
      return;
    }
    const marks = sheetMarks(g);
    drawMarks(sheet.overlay, marks, missingToggle.checked, sheet.tx, sheet.ty, SHEET_UNIT);
    const msgs = toViewsMessages(g);
    sheet.banner.replaceChildren(
      h(
        'div',
        { class: `results ${g.allCorrect ? 'results-ok' : ''}`, role: 'status' },
        h('div', { class: 'results-head' }, summaryChips(toViewsSummary(g)), h('div', { class: 'results-tools' }, counter, !g.allCorrect && missingLabel)),
        hasMarks(marks) && legend({ missingHidden: gradeHidden, wrongStyle: marks.wrongStyle.length > 0 }),
        h('ul', { class: 'messages' }, ...msgs.map((m) => h('li', {}, m))),
      ),
    );
  }

  function instructions(): string {
    if (rotation === 'none') return gradeHidden ? t.toViews.instructionsHiddenNoRotate : t.toViews.instructionsNoRotate;
    return gradeHidden ? t.toViews.instructionsHidden : t.toViews.instructions;
  }

  const element = h(
    'div',
    { class: 'screen to-views' },
    exerciseHeader(ex, back, instructions(), isDirty),
    h(
      'div',
      { class: 'split split-sheet' },
      h('section', { class: 'pane pane-sheet', 'aria-label': t.toViews.sheet }, sheet.element),
      h('section', { class: 'pane pane-3d', 'aria-label': t.toViews.piece }, viewer.element),
    ),
  );

  return {
    element,
    isDirty,
    dispose: () => {
      unguard();
      sheet.dispose();
      viewer.dispose();
      element.remove();
    },
  };
}
