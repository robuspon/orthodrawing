/** Rendering of grading results: summary chips, messages and marks on a sheet. */
import type { ToViewsGrade } from '../core/grading/gradeToViews';
import { type SegKey, segEndpoints } from '../core/segments';
import { VIEW_KINDS } from '../core/views';
import { es } from '../i18n/es';
import { h, svg } from './dom';

export interface SummaryItem {
  label: string;
  ok: boolean;
}

/** Row of ✔/✘ chips (icon + colour + text, never colour alone). */
export function summaryChips(items: SummaryItem[]): HTMLElement {
  return h(
    'ul',
    { class: 'summary-chips' },
    ...items.map((it) =>
      h(
        'li',
        { class: `chip ${it.ok ? 'chip-ok' : 'chip-bad'}` },
        h('span', { class: 'chip-icon', 'aria-hidden': 'true' }, it.ok ? '✔' : '✘'),
        h('span', {}, it.label),
        h('span', { class: 'sr-only' }, `: ${it.ok ? es.grade.ok : es.grade.wrong}`),
      ),
    ),
  );
}

export function legend(): HTMLElement {
  return h(
    'div',
    { class: 'legend' },
    h('span', { class: 'legend-item' }, h('span', { class: 'legend-swatch extra', 'aria-hidden': 'true' }), es.grade.legendExtra),
    h('span', { class: 'legend-item' }, h('span', { class: 'legend-swatch missing', 'aria-hidden': 'true' }), es.grade.legendMissing),
  );
}

/** Feedback messages for the "3D to views" exercise. */
export function toViewsMessages(g: ToViewsGrade): string[] {
  if (g.allCorrect) return [es.grade.congrats];
  const msgs: string[] = [];
  let anyMissing = false;
  for (const kind of VIEW_KINDS) {
    const v = g.views[kind];
    if (!v.found) {
      msgs.push(es.grade.notFound(es.viewsArticle[kind]));
      continue;
    }
    if (v.variant === 'right-profile') msgs.push(es.grade.rightProfile);
    else if (v.variant !== 'plain') msgs.push(es.grade.rotatedPlan);
    else if (!v.correct) msgs.push(es.grade.viewErrors(es.views[kind], v.extra.length, v.missing.length));
    if (v.missing.length) anyMissing = true;
  }
  for (const issue of g.placement.issues) msgs.push(es.grade.placementIssues[issue]);
  if (g.stray.length) msgs.push(es.grade.stray);
  if (VIEW_KINDS.some((k) => g.views[k].hiddenDrawn.length)) msgs.push(es.grade.hiddenDrawn);
  if (anyMissing) msgs.push(es.grade.missingHint);
  return msgs;
}

export function toViewsSummary(g: ToViewsGrade): SummaryItem[] {
  return [
    ...VIEW_KINDS.map((k) => ({ label: es.views[k], ok: g.views[k].correct })),
    { label: es.grade.placement, ok: g.placement.ok },
  ];
}

/** Draws correction marks: extra lines (red, thick, with a cross) and optionally missing ones (orange, dashed). */
export function drawMarks(
  layer: SVGGElement,
  extra: Iterable<SegKey>,
  missing: Iterable<SegKey>,
  showMissing: boolean,
  tx: (u: number) => number,
  ty: (v: number) => number,
  unit: number,
): void {
  layer.replaceChildren();
  if (showMissing) {
    for (const k of missing) {
      const [a, b] = segEndpoints(k);
      layer.append(svg('line', { class: 'mark missing', x1: tx(a[0]), y1: ty(a[1]), x2: tx(b[0]), y2: ty(b[1]) }));
    }
  }
  for (const k of extra) {
    const [a, b] = segEndpoints(k);
    layer.append(svg('line', { class: 'mark extra', x1: tx(a[0]), y1: ty(a[1]), x2: tx(b[0]), y2: ty(b[1]) }));
    const mx = tx((a[0] + b[0]) / 2);
    const my = ty((a[1] + b[1]) / 2);
    const r = unit * 0.13;
    layer.append(
      svg('path', { class: 'mark extra-cross', d: `M${mx - r} ${my - r} L${mx + r} ${my + r} M${mx + r} ${my - r} L${mx - r} ${my + r}` }),
    );
  }
}

export function allExtra(g: ToViewsGrade): SegKey[] {
  return [...VIEW_KINDS.flatMap((k) => g.views[k].extra), ...g.stray];
}

export function allMissing(g: ToViewsGrade): SegKey[] {
  return VIEW_KINDS.flatMap((k) => g.views[k].missing);
}
