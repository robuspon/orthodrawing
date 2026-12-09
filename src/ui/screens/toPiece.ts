/** Exercise "from views to 3D": the student builds a piece that has the given views. */
import { type ToPieceGrade, gradeToPiece, targetViews } from '../../core/grading/gradeToPiece';
import { type Piece, createPiece, isConnected } from '../../core/piece';
import { VIEW_KINDS, computeViews } from '../../core/views';
import { es } from '../../i18n/es';
import { h } from '../dom';
import { Editor3D } from '../editor3d/Editor3D';
import { compareViewSvg, legend, plainViewSvg, summaryChips } from '../gradeResults';
import { renderViewsSheet } from '../viewSheet';
import type { Navigator, Screen } from './screen';

export interface ToPieceState {
  grade: ToPieceGrade | null;
  corrections: number;
  editor: Editor3D;
}

export function toPieceScreen(nav: Navigator, target: Piece, title: string, onState?: (s: ToPieceState) => void): Screen {
  const targets = targetViews(target);
  let grade: ToPieceGrade | null = null;
  let corrections = 0;
  let stale = false;

  const editor = new Editor3D(createPiece(target.nx, target.ny, target.nz), {
    editable: true,
    onChange: () => {
      if (grade) {
        stale = true;
        render();
      }
    },
  });

  const missingToggle = h('input', { type: 'checkbox', disabled: true });
  missingToggle.addEventListener('change', () => render());
  const counter = h('span', { class: 'counter', 'aria-live': 'polite' });
  const checkBtn = h('button', { class: 'tool primary', type: 'button', onclick: () => check() }, '✓ ', es.grade.check);
  const results = h('div', { class: 'to-piece-results' });

  function check(): void {
    grade = gradeToPiece(targets, editor.getPiece());
    corrections++;
    stale = false;
    missingToggle.disabled = false;
    render();
    onState?.({ grade, corrections, editor });
  }

  function render(): void {
    counter.textContent = corrections ? es.grade.corrections(corrections) : '';
    if (!grade) return;
    if (stale) {
      results.replaceChildren(h('p', { class: 'stale' }, es.toPiece.stale));
      return;
    }
    const g = grade;
    const msgs: string[] = [];
    if (g.empty) msgs.push(es.toPiece.empty);
    else if (g.allCorrect) msgs.push(es.toPiece.congrats);
    else {
      for (const k of VIEW_KINDS) {
        const v = g.views[k];
        if (!v.correct) msgs.push(es.grade.viewErrors(es.views[k], v.extra.length, v.missing.length));
      }
      if (VIEW_KINDS.some((k) => g.views[k].missing.length)) msgs.push(es.grade.missingHint);
    }
    const piece = editor.getPiece();
    if (!g.empty && !isConnected(piece)) msgs.push(es.practice.disconnected);

    const rows = g.empty
      ? []
      : VIEW_KINDS.map((k) => {
          const v = g.views[k];
          return h(
            'div',
            { class: 'compare-row' },
            h('div', { class: 'compare-title' }, summaryChips([{ label: es.views[k], ok: v.correct }])),
            h('figure', {}, plainViewSvg(targets[k].visible, `${es.views[k]}: ${es.toPiece.target}`), h('figcaption', {}, es.toPiece.target)),
            h(
              'figure',
              {},
              compareViewSvg(targets[k].visible, v.student, v.extra, v.missing, missingToggle.checked, `${es.views[k]}: ${es.toPiece.yours}`),
              h('figcaption', {}, es.toPiece.yours),
            ),
          );
        });
    results.replaceChildren(
      h(
        'div',
        { class: `results ${g.allCorrect ? 'results-ok' : ''}`, role: 'status' },
        h('div', { class: 'results-head' }, summaryChips(VIEW_KINDS.map((k) => ({ label: es.views[k], ok: !g.empty && g.views[k].correct }))), !g.allCorrect && !g.empty && legend()),
        h('ul', { class: 'messages' }, ...msgs.map((m) => h('li', {}, m))),
      ),
      ...rows,
    );
  }

  const element = h(
    'div',
    { class: 'screen to-piece' },
    h(
      'header',
      { class: 'topbar' },
      h('button', { class: 'link-button', type: 'button', onclick: () => nav.goHome() }, '← ', es.common.back),
      h('h1', {}, title),
      h('p', { class: 'topbar-note' }, es.toPiece.instructions),
    ),
    h(
      'div',
      { class: 'split' },
      h('section', { class: 'pane pane-3d', 'aria-label': es.toPiece.build }, editor.element),
      h(
        'section',
        { class: 'pane pane-views' },
        h(
          'div',
          { class: 'pane-header' },
          h('h2', {}, es.toPiece.targetViews),
          h('div', { class: 'tool-group' }, counter, h('label', { class: 'check' }, missingToggle, ' ', es.grade.showMissing), checkBtn),
        ),
        h(
          'div',
          { class: 'pane-scroll' },
          h('div', { class: 'sheet-host target-sheet' }, renderViewsSheet(target, computeViews(target), { showHidden: false })),
          results,
        ),
      ),
    ),
  );

  return {
    element,
    dispose: () => {
      editor.dispose();
      element.remove();
    },
  };
}
