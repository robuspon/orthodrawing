/**
 * Exercise "from views to 3D" answered by drawing the isometric perspective:
 * the student sees the three views and draws the piece on an isometric sheet,
 * seen from the front-left or front-right (the teacher's choice).
 */
import { createDrawing, drawnLines, isoSheetSizeFor } from '../../core/drawing';
import { type IsoGrade, expectedIso, gradeIso } from '../../core/grading/gradeIso';
import { cropToContent } from '../../core/piece';
import { type Exercise, gradesHidden, viewsShowHidden } from '../../core/share/exercise';
import { DEFAULT_PROFILE, computeViews } from '../../core/views';
import { t } from '../../i18n';
import { h } from '../dom';
import { drawIsoMarks, isoMessages, legend, summaryChips } from '../gradeResults';
import { exportPdf } from '../pdfExport';
import { SHEET_UNIT, Sheet2D } from '../sheet2d/Sheet2D';
import { renderViewsSheet } from '../viewSheet';
import { exerciseHeader, guardLeaving } from './exerciseHeader';
import type { BackTarget, Screen } from './screen';

const MAX_VIEW_UNIT = 36; // px per grid unit in the target views

export function toIsoScreen(ex: Exercise, back: BackTarget | null): Screen {
  // Trimmed to its bounding box: the views and the sheet fit the piece itself.
  const piece = cropToContent(ex.piece);
  const side = ex.profileSide ?? DEFAULT_PROFILE;
  const isoSide = ex.isoSide ?? DEFAULT_PROFILE;
  const gradeHidden = gradesHidden(ex);
  const expected = expectedIso(piece, isoSide);
  const { width, height } = isoSheetSizeFor(piece);
  let grade: IsoGrade | null = null;
  let corrections = 0;
  let stale = false;

  const sheet = new Sheet2D(createDrawing(width, height, 'iso'), {
    isoSide,
    onChange: () => {
      if (!grade) return;
      stale = true;
      renderResults();
    },
  });
  const isDirty = () => sheet.getDrawing().strokes.length > 0;
  const unguard = guardLeaving(isDirty);

  const missingToggle = h('input', { type: 'checkbox', disabled: true });
  missingToggle.addEventListener('change', () => renderResults());
  const counter = h('span', { class: 'counter', 'aria-live': 'polite' });
  const checkBtn = h('button', { class: 'tool primary', type: 'button', onclick: () => check() }, '✓ ', t.grade.check);
  const pdfBtn = h('button', { class: 'tool', type: 'button', disabled: true, title: t.pdf.needCheck, onclick: () => void pdf() }, '⬇ ', t.pdf.download);
  const missingLabel = h('label', { class: 'check' }, missingToggle, ' ', t.grade.showMissing);
  sheet.toolbarEnd.append(checkBtn, pdfBtn);

  const views = computeViews(piece, side);
  const summary = (g: IsoGrade) => [{ label: t.toIso.perspective, ok: g.correct }];

  async function pdf(): Promise<void> {
    if (!grade || stale) return;
    const g = grade;
    await exportPdf({
      exercise: ex,
      corrections,
      summary: summary(g),
      messages: isoMessages(g, isoSide),
      views: { piece, views, showHidden: viewsShowHidden(ex) },
      content: {
        kind: 'iso',
        sheet: { width, height, drawn: drawnLines(sheet.getDrawing()), marks: g, gradeHidden },
      },
    });
  }

  function check(): void {
    grade = gradeIso(expected, drawnLines(sheet.getDrawing()), { gradeHidden });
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
    drawIsoMarks(sheet.overlay, g, missingToggle.checked, sheet.point, SHEET_UNIT);
    const hasMarks = g.extra.length + g.wrongStyle.length + g.missing.length + g.missingHidden.length > 0;
    sheet.banner.replaceChildren(
      h(
        'div',
        { class: `results ${g.correct ? 'results-ok' : ''}`, role: 'status' },
        h('div', { class: 'results-head' }, summaryChips(summary(g)), h('div', { class: 'results-tools' }, counter, !g.correct && !g.empty && missingLabel)),
        !g.empty && hasMarks && legend({ missingHidden: gradeHidden, wrongStyle: g.wrongStyle.length > 0 }),
        h('ul', { class: 'messages' }, ...isoMessages(g, isoSide).map((m) => h('li', {}, m))),
      ),
    );
  }

  const instructions = `${isoSide === 'left' ? t.toIso.instructionsLeft : t.toIso.instructionsRight}${gradeHidden ? ` ${t.toIso.hiddenNote}` : ''}`;

  // Small pieces would be blown up to fill the pane: cap the scale at a comfortable size.
  const targetViews = renderViewsSheet(piece, views, { showHidden: viewsShowHidden(ex) });
  targetViews.style.maxWidth = `${(targetViews.viewBox.baseVal.width / 40) * MAX_VIEW_UNIT}px`;

  const element = h(
    'div',
    { class: 'screen to-iso' },
    exerciseHeader(ex, back, instructions, isDirty),
    h(
      'div',
      { class: 'split split-sheet' },
      h('section', { class: 'pane pane-sheet', 'aria-label': t.toIso.sheet }, sheet.element),
      h(
        'section',
        { class: 'pane pane-views' },
        h('div', { class: 'pane-header' }, h('h2', {}, t.toPiece.targetViews)),
        h('div', { class: 'pane-scroll' }, h('div', { class: 'sheet-host target-sheet' }, targetViews)),
      ),
    ),
  );

  return {
    element,
    isDirty,
    dispose: () => {
      unguard();
      sheet.dispose();
      element.remove();
    },
  };
}
