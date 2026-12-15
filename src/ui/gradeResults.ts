/** Rendering of grading results: summary chips, messages and marks on a sheet. */
import type { ToViewsGrade } from '../core/grading/gradeToViews';
import type { IsoGrade } from '../core/grading/gradeIso';
import { FINE, type IsoKey, type IsoLine, fromFine, isoLines, isoToScreen } from '../core/iso/isoLattice';
import { type Node2, type SegKey, segEndpoints } from '../core/segments';
import { type ProfileSide, VIEW_KINDS, projectionOf } from '../core/views';
import type { ViewName } from '../i18n/es';
import { t } from '../i18n';
import { h, svg } from './dom';
import { viewName, viewNameArticle } from './viewNames';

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
        h('span', { class: 'sr-only' }, `: ${it.ok ? t.grade.ok : t.grade.wrong}`),
      ),
    ),
  );
}

/** Correction marks on a drawing (sheet coordinates). */
export interface Marks {
  extra: SegKey[];
  /** Missing visible edges (solid). */
  missing: SegKey[];
  /** Missing hidden edges (dashed). */
  missingHidden: SegKey[];
  /** Lines on an edge but with the wrong type. */
  wrongStyle: SegKey[];
}

export function sheetMarks(g: ToViewsGrade): Marks {
  return {
    extra: [...VIEW_KINDS.flatMap((k) => g.views[k].extra), ...g.stray],
    missing: VIEW_KINDS.flatMap((k) => g.views[k].missing),
    missingHidden: VIEW_KINDS.flatMap((k) => g.views[k].missingHidden),
    wrongStyle: VIEW_KINDS.flatMap((k) => g.views[k].wrongStyle),
  };
}

export const hasMarks = (m: Marks): boolean =>
  m.extra.length + m.missing.length + m.missingHidden.length + m.wrongStyle.length > 0;

type MarkKind = 'extra' | 'wrong' | 'missing' | 'missingHidden';

/** Small SVG sample of a mark, drawn like on the sheet (shape, not only colour). */
function swatch(kind: MarkKind): SVGSVGElement {
  const root = svg('svg', { class: 'legend-swatch', viewBox: '0 0 34 16', width: 34, height: 16, 'aria-hidden': 'true' });
  const layer = svg('g', {});
  const one: SegKey[] = ['0,0,h'];
  const marks: Marks = { extra: [], missing: [], missingHidden: [], wrongStyle: [] };
  if (kind === 'extra') marks.extra = one;
  else if (kind === 'wrong') marks.wrongStyle = one;
  else if (kind === 'missing') marks.missing = one;
  else marks.missingHidden = one;
  drawMarks(layer, marks, true, (u) => 5 + u * 24, () => 8, 26);
  root.append(layer);
  return root;
}

export function legend(opts: { missingHidden?: boolean; wrongStyle?: boolean } = {}): HTMLElement {
  const item = (kind: MarkKind, text: string) => h('span', { class: 'legend-item' }, swatch(kind), text);
  return h(
    'div',
    { class: 'legend' },
    item('extra', t.grade.legendExtra),
    opts.wrongStyle && item('wrong', t.grade.legendWrongStyle),
    item('missing', t.grade.legendMissing),
    opts.missingHidden && item('missingHidden', t.grade.legendMissingHidden),
  );
}

/** Feedback messages for the "3D to views" exercise. */
export function toViewsMessages(g: ToViewsGrade): string[] {
  if (g.allCorrect) return [t.grade.congrats];
  const msgs: string[] = [];
  let anyMissing = false;
  const side = g.profileSide;
  const name = (k: typeof VIEW_KINDS[number]) => projectionOf(k, side) as ViewName;
  for (const kind of VIEW_KINDS) {
    const v = g.views[kind];
    if (!v.found) {
      // A drawing where this view goes: say what it looks like rather than "not found".
      const hint = g.hints[kind];
      if (hint?.looksLike) msgs.push(t.grade.blockLooksLike(hint.pos, name(hint.looksLike), name(kind)));
      else if (hint) msgs.push(t.grade.blockMismatch(hint.pos, name(kind), hint));
      else msgs.push(t.grade.notFound(viewNameArticle(kind, side)));
      continue;
    }
    if (v.variant === 'other-profile') msgs.push(side === 'left' ? t.grade.rightProfile : t.grade.leftProfile);
    else if (v.variant !== 'plain') msgs.push(t.grade.rotatedPlan);
    else if (!v.correct) {
      msgs.push(t.grade.viewErrors(viewName(kind, side), {
        extra: v.extra.length,
        missing: v.missing.length,
        missingHidden: v.missingHidden.length,
        wrongStyle: v.wrongStyle.length,
      }));
    }
    if (v.missing.length || v.missingHidden.length) anyMissing = true;
  }
  for (const issue of g.placement.issues) msgs.push(t.grade.placementIssues[issue]);
  // Stray lines already explained by a hint (a drawing that matches no view) need no second message.
  const explained = new Set(VIEW_KINDS.flatMap((k) => (g.hints[k] && !g.hints[k]!.looksLike ? g.hints[k]!.segs : [])));
  if (g.stray.some((k) => !explained.has(k))) msgs.push(t.grade.stray);
  if (VIEW_KINDS.some((k) => g.views[k].wrongStyle.length)) msgs.push(t.grade.wrongStyleHint);
  if (VIEW_KINDS.some((k) => g.views[k].hiddenDrawn.length)) msgs.push(t.grade.hiddenDrawn);
  if (anyMissing) msgs.push(t.grade.missingHint);
  return msgs;
}

export function toViewsSummary(g: ToViewsGrade): SummaryItem[] {
  return [
    ...VIEW_KINDS.map((k) => ({ label: viewName(k, g.profileSide), ok: g.views[k].correct })),
    { label: t.grade.placement, ok: g.placement.ok },
  ];
}

/**
 * Draws correction marks. Extra lines: red, thick, with a cross. Wrong line
 * type: red, thick, with a ring. Missing lines (optional): orange band with
 * the expected line type along its centre (solid or dashed).
 */
export function drawMarks(
  layer: SVGGElement,
  marks: Marks,
  showMissing: boolean,
  tx: (u: number) => number,
  ty: (v: number) => number,
  unit: number,
): void {
  layer.replaceChildren();
  const line = (k: SegKey, cls: string) => {
    const [a, b] = segEndpoints(k);
    layer.append(svg('line', { class: `mark ${cls}`, x1: tx(a[0]), y1: ty(a[1]), x2: tx(b[0]), y2: ty(b[1]) }));
  };
  const mid = (k: SegKey): [number, number] => {
    const [a, b] = segEndpoints(k);
    return [tx((a[0] + b[0]) / 2), ty((a[1] + b[1]) / 2)];
  };
  if (showMissing) {
    for (const k of marks.missing) { line(k, 'missing-band'); line(k, 'missing'); }
    for (const k of marks.missingHidden) { line(k, 'missing-band'); line(k, 'missing dashed'); }
  }
  const r = unit * 0.13;
  for (const k of marks.extra) {
    line(k, 'extra');
    const [mx, my] = mid(k);
    layer.append(svg('path', { class: 'mark extra-cross', d: `M${mx - r} ${my - r} L${mx + r} ${my + r} M${mx + r} ${my - r} L${mx - r} ${my + r}` }));
  }
  for (const k of marks.wrongStyle) {
    line(k, 'extra');
    const [mx, my] = mid(k);
    layer.append(svg('circle', { class: 'mark wrong-ring', cx: mx, cy: my, r: r * 1.05 }));
  }
}

/** Hidden edges of a compared view, when the exercise shows them. */
export interface HiddenCompare {
  target: Iterable<SegKey>;
  student: Iterable<SegKey>;
  extra: Iterable<SegKey>;
  missing: Iterable<SegKey>;
}

/**
 * Small SVG with a target view (faint, wide) and the student's view on top,
 * with correction marks. Coordinates are those of the normalized target view.
 * Hidden edges, if given, are dashed.
 */
export function compareViewSvg(
  target: Iterable<SegKey>,
  student: Iterable<SegKey>,
  extra: Iterable<SegKey>,
  missing: Iterable<SegKey>,
  showMissing: boolean,
  label: string,
  hidden?: HiddenCompare,
): SVGSVGElement {
  const hid = { target: [...(hidden?.target ?? [])], student: [...(hidden?.student ?? [])] };
  const all = [...target, ...student, ...hid.target, ...hid.student];
  let minX = 0, minY = 0, maxX = 1, maxY = 1;
  for (const k of all) for (const [x, y] of segEndpoints(k)) {
    minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  const U = 30;
  const M = 0.6;
  const W = maxX - minX + 2 * M;
  const H = maxY - minY + 2 * M;
  const tx = (u: number) => (u - minX + M) * U;
  const ty = (v: number) => (maxY + M - v) * U;
  const root = svg('svg', {
    viewBox: `0 0 ${W * U} ${H * U}`,
    width: Math.round(W * 40),
    height: Math.round(H * 40),
    class: 'compare-view',
    role: 'img',
    'aria-label': label,
  });
  const dots = svg('g', { class: 'dots' });
  for (let v = minY; v <= maxY; v++) for (let u = minX; u <= maxX; u++) dots.append(svg('circle', { cx: tx(u), cy: ty(v), r: U * 0.05 }));
  const tgt = svg('g', { class: 'target' });
  const stu = svg('g', { class: 'student' });
  const marks = svg('g', { class: 'marks' });
  const line = (g: SVGGElement, k: SegKey, cls: string) => {
    const [a, b] = segEndpoints(k);
    g.append(svg('line', { class: cls, x1: tx(a[0]), y1: ty(a[1]), x2: tx(b[0]), y2: ty(b[1]) }));
  };
  for (const k of target) line(tgt, k, 'seg target-seg');
  for (const k of hid.target) line(tgt, k, 'seg target-seg dashed');
  for (const k of student) line(stu, k, 'seg student-seg');
  for (const k of hid.student) line(stu, k, 'seg student-seg dashed');
  drawMarks(
    marks,
    { extra: [...extra, ...(hidden?.extra ?? [])], missing: [...missing], missingHidden: [...(hidden?.missing ?? [])], wrongStyle: [] },
    showMissing,
    tx,
    ty,
    U,
  );
  root.append(dots, tgt, stu, marks);
  return root;
}

/** Plain SVG of a single normalized view (no marks). */
export function plainViewSvg(segs: Iterable<SegKey>, label: string, hidden: Iterable<SegKey> = []): SVGSVGElement {
  const h = [...hidden];
  return compareViewSvg(segs, segs, [], [], false, label, { target: h, student: h, extra: [], missing: [] });
}

export interface IsoMarks {
  extra: Iterable<IsoKey>;
  missing: Iterable<IsoKey>;
  missingHidden: Iterable<IsoKey>;
  wrongStyle: Iterable<IsoKey>;
}

/**
 * Correction marks on the isometric sheet, as drawMarks does on the views
 * sheet. Fine pieces are joined into whole lines first, so each wrong line
 * gets one cross or ring, at its middle. `point` maps lattice nodes to SVG.
 */
export function drawIsoMarks(layer: SVGGElement, marks: IsoMarks, showMissing: boolean, point: (n: Node2) => [number, number], unit: number): void {
  layer.replaceChildren();
  const ends = (l: IsoLine) => [point(fromFine(l.from)), point(fromFine(l.to))] as const;
  const line = (l: IsoLine, cls: string) => {
    const [[x1, y1], [x2, y2]] = ends(l);
    layer.append(svg('line', { class: `mark ${cls}`, x1, y1, x2, y2 }));
  };
  const mid = (l: IsoLine): [number, number] => {
    const [[x1, y1], [x2, y2]] = ends(l);
    return [(x1 + x2) / 2, (y1 + y2) / 2];
  };
  if (showMissing) {
    for (const l of isoLines(marks.missing)) { line(l, 'missing-band'); line(l, 'missing'); }
    for (const l of isoLines(marks.missingHidden)) { line(l, 'missing-band'); line(l, 'missing dashed'); }
  }
  const r = unit * 0.13;
  for (const l of isoLines(marks.extra)) {
    line(l, 'extra');
    const [mx, my] = mid(l);
    layer.append(svg('path', { class: 'mark extra-cross', d: `M${mx - r} ${my - r} L${mx + r} ${my + r} M${mx + r} ${my - r} L${mx - r} ${my + r}` }));
  }
  for (const l of isoLines(marks.wrongStyle)) {
    line(l, 'extra');
    const [mx, my] = mid(l);
    layer.append(svg('circle', { class: 'mark wrong-ring', cx: mx, cy: my, r: r * 1.05 }));
  }
}

/** Feedback messages for an isometric perspective. Counts are whole lines, not fine pieces. */
export function isoMessages(g: IsoGrade, side: ProfileSide): string[] {
  if (g.empty) return [t.toIso.empty];
  if (g.correct) return [t.toIso.congrats];
  const msgs: string[] = [];
  if (g.variant === 'other-side') msgs.push(side === 'left' ? t.toIso.otherSideLeft : t.toIso.otherSideRight);
  const n = (keys: IsoKey[]) => isoLines(keys).length;
  const counts = { extra: n(g.extra), missing: n(g.missing), missingHidden: n(g.missingHidden), wrongStyle: n(g.wrongStyle) };
  if (counts.extra || counts.missing || counts.missingHidden || counts.wrongStyle) msgs.push(t.grade.viewErrors(t.toIso.perspective, counts));
  if (g.joints.length) msgs.push(t.toIso.joints);
  if (g.wrongStyle.length) msgs.push(t.grade.wrongStyleHint);
  if (g.hiddenDrawn.length) msgs.push(t.grade.hiddenDrawn);
  if (g.missing.length || g.missingHidden.length) msgs.push(t.grade.missingHint);
  return msgs;
}

/**
 * SVG of an isometric perspective (fine pieces), sized to its lines: the
 * teacher's preview. Hidden edges dashed, when asked for.
 */
/** `changed`: pieces drawn highlighted (for instance, where another piece differs). */
export function isoPerspectiveSvg(visible: Iterable<IsoKey>, hidden: Iterable<IsoKey>, showHidden: boolean, label: string, changed: ReadonlySet<IsoKey> = new Set()): SVGSVGElement {
  const S = 40;
  const pad = 0.6;
  const split = (set: Iterable<IsoKey>): [IsoKey[], IsoKey[]] => {
    const same: IsoKey[] = [];
    const diff: IsoKey[] = [];
    for (const k of set) (changed.has(k) ? diff : same).push(k);
    return [same, diff];
  };
  const [visSame, visDiff] = split(visible);
  const [hidSame, hidDiff] = showHidden ? split(hidden) : [[], []];
  const vis = isoLines(visSame);
  const hid = isoLines(hidSame);
  const visChanged = isoLines(visDiff);
  const hidChanged = isoLines(hidDiff);
  const pts = [...vis, ...hid, ...visChanged, ...hidChanged].flatMap((l) => [l.from, l.to]).map((n) => isoToScreen(n[0] / FINE, n[1] / FINE));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(0, ...xs) - pad;
  const maxX = Math.max(1, ...xs) + pad;
  const minY = Math.min(0, ...ys) - pad;
  const maxY = Math.max(1, ...ys) + pad;
  const root = svg('svg', { viewBox: `0 0 ${(maxX - minX) * S} ${(maxY - minY) * S}`, class: 'views-sheet iso-preview', role: 'img', 'aria-label': label });
  const put = (l: IsoLine, cls: string) => {
    const [x1, y1] = isoToScreen(l.from[0] / FINE, l.from[1] / FINE);
    const [x2, y2] = isoToScreen(l.to[0] / FINE, l.to[1] / FINE);
    root.append(svg('line', { class: cls, x1: (x1 - minX) * S, y1: (maxY - y1) * S, x2: (x2 - minX) * S, y2: (maxY - y2) * S }));
  };
  for (const l of hid) put(l, 'seg hidden');
  for (const l of vis) put(l, 'seg visible');
  for (const l of hidChanged) put(l, 'seg hidden changed');
  for (const l of visChanged) put(l, 'seg visible changed');
  return root;
}
