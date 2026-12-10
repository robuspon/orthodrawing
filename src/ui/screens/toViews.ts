/** Exercise "from 3D to views": the student draws the three views of a given piece. */
import { createDrawing, drawingSegments, sheetSizeFor } from '../../core/drawing';
import { cropToContent } from '../../core/piece';
import { expectedViews } from '../../core/grading/expected';
import { type ToViewsGrade, gradeToViews } from '../../core/grading/gradeToViews';
import type { Exercise } from '../../core/share/exercise';
import { es } from '../../i18n/es';
import { h } from '../dom';
import { Editor3D } from '../editor3d/Editor3D';
import { allExtra, allMissing, drawMarks, legend, summaryChips, toViewsMessages, toViewsSummary } from '../gradeResults';
import { SHEET_UNIT, Sheet2D } from '../sheet2d/Sheet2D';
import { exportPdf } from '../pdfExport';
import { exerciseHeader, guardLeaving } from './exerciseHeader';
import type { BackTarget, Screen } from './screen';

export function toViewsScreen(ex: Exercise, back: BackTarget): Screen {
  const piece = ex.piece;
  const expected = expectedViews(piece);
  const { width, height } = sheetSizeFor(piece);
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
  const viewer = new Editor3D(cropToContent(piece), { editable: false, container: true });
  const isDirty = () => sheet.getDrawing().strokes.length > 0;
  const unguard = guardLeaving(isDirty);

  const missingToggle = h('input', { type: 'checkbox', disabled: true });
  missingToggle.addEventListener('change', () => renderResults());
  const counter = h('span', { class: 'counter', 'aria-live': 'polite' });
  const checkBtn = h('button', { class: 'tool primary', type: 'button', onclick: () => check() }, '✓ ', es.grade.check);
  const pdfBtn = h('button', { class: 'tool', type: 'button', disabled: true, title: es.pdf.needCheck, onclick: () => void pdf() }, '⬇ ', es.pdf.download);
  sheet.toolbarEnd.append(counter, h('label', { class: 'check' }, missingToggle, ' ', es.grade.showMissing), checkBtn, pdfBtn);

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
        sheet: { width, height, drawn: drawingSegments(sheet.getDrawing()), extra: allExtra(g), missing: allMissing(g) },
      },
    });
  }

  function check(): void {
    grade = gradeToViews(expected, drawingSegments(sheet.getDrawing()));
    corrections++;
    stale = false;
    missingToggle.disabled = false;
    renderResults();
  }

  function renderResults(): void {
    counter.textContent = corrections ? es.grade.corrections(corrections) : '';
    pdfBtn.disabled = !grade || stale;
    pdfBtn.title = pdfBtn.disabled ? es.pdf.needCheck : '';
    if (!grade) return;
    const g = grade;
    if (stale) {
      sheet.overlay.replaceChildren();
      sheet.banner.replaceChildren(h('p', { class: 'stale' }, es.grade.stale));
      return;
    }
    drawMarks(sheet.overlay, allExtra(g), allMissing(g), missingToggle.checked, sheet.tx, sheet.ty, SHEET_UNIT);
    const msgs = toViewsMessages(g);
    sheet.banner.replaceChildren(
      h(
        'div',
        { class: `results ${g.allCorrect ? 'results-ok' : ''}`, role: 'status' },
        h('div', { class: 'results-head' }, summaryChips(toViewsSummary(g)), (allExtra(g).length > 0 || allMissing(g).length > 0) && legend()),
        h('ul', { class: 'messages' }, ...msgs.map((m) => h('li', {}, m))),
      ),
    );
  }

  const element = h(
    'div',
    { class: 'screen to-views' },
    exerciseHeader(ex, back, es.toViews.instructions, isDirty),
    h(
      'div',
      { class: 'split split-sheet' },
      h('section', { class: 'pane pane-sheet', 'aria-label': es.toViews.sheet }, sheet.element),
      h('section', { class: 'pane pane-3d', 'aria-label': es.toViews.piece }, viewer.element),
    ),
  );

  return {
    element,
    dispose: () => {
      unguard();
      sheet.dispose();
      viewer.dispose();
      element.remove();
    },
  };
}
