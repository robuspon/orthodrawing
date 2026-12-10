/**
 * Student drawing on the 2D sheet. The drawing keeps the strokes as drawn
 * (so a right click can delete "the line I drew"); the graded content is the
 * union of their unit segments, with overlaps and duplicates merged.
 * Each unit segment takes the line type (solid or dashed) of the most recent
 * stroke covering it, so drawing over a line with the other type changes it.
 */
import type { Piece } from './piece';
import { type Node2, type SegKey, type SegSet, decompose, isValidDirection, segEndpoints } from './segments';

export interface Stroke {
  readonly a: Node2;
  readonly b: Node2;
  /** Dashed line (hidden edge). */
  readonly dashed?: boolean;
}

/** Drawn unit segments split by line type (disjoint sets). */
export interface DrawnLines {
  solid: SegSet;
  dashed: SegSet;
}

export interface Drawing {
  readonly width: number;
  readonly height: number;
  readonly strokes: readonly Stroke[];
}

/** Extra room (units) around the three views on the sheet. */
export const SHEET_MARGIN = 4;

export function sheetSizeFor(p: Pick<Piece, 'nx' | 'ny' | 'nz'>): { width: number; height: number } {
  return { width: p.nx + p.ny + SHEET_MARGIN, height: p.nz + p.ny + SHEET_MARGIN };
}

export function createDrawing(width: number, height: number): Drawing {
  return { width, height, strokes: [] };
}

export function inSheet(d: Pick<Drawing, 'width' | 'height'>, n: Node2): boolean {
  return n[0] >= 0 && n[1] >= 0 && n[0] <= d.width && n[1] <= d.height;
}

/** Nearest node to a point in sheet units, clamped to the sheet. */
export function snapToNode(d: Pick<Drawing, 'width' | 'height'>, x: number, y: number): Node2 {
  return [Math.min(Math.max(Math.round(x), 0), d.width), Math.min(Math.max(Math.round(y), 0), d.height)];
}

export const strokeSegments = (s: Stroke): SegKey[] => decompose(s.a, s.b) ?? [];

export function drawingSegments(d: Drawing): SegSet {
  const out: SegSet = new Set();
  for (const s of d.strokes) for (const k of strokeSegments(s)) out.add(k);
  return out;
}

export function drawnLines(d: Drawing): DrawnLines {
  const style = new Map<SegKey, boolean>();
  for (const s of d.strokes) for (const k of strokeSegments(s)) style.set(k, !!s.dashed);
  const out: DrawnLines = { solid: new Set(), dashed: new Set() };
  for (const [k, dashed] of style) (dashed ? out.dashed : out.solid).add(k);
  return out;
}

export type StrokeProblem = 'zero-length' | 'invalid-direction' | 'outside';

export function strokeProblem(d: Drawing, a: Node2, b: Node2): StrokeProblem | null {
  if (a[0] === b[0] && a[1] === b[1]) return 'zero-length';
  if (!inSheet(d, a) || !inSheet(d, b)) return 'outside';
  if (!isValidDirection(a, b)) return 'invalid-direction';
  return null;
}

export type AddResult =
  | { ok: true; drawing: Drawing; changed: boolean }
  | { ok: false; problem: StrokeProblem };

/**
 * Adds a stroke. A stroke that adds no new unit segment and changes no line
 * type is accepted but changes nothing.
 */
export function addStroke(d: Drawing, a: Node2, b: Node2, dashed = false): AddResult {
  const problem = strokeProblem(d, a, b);
  if (problem) return { ok: false, problem };
  const lines = drawnLines(d);
  const same = dashed ? lines.dashed : lines.solid;
  const stroke: Stroke = dashed ? { a: [a[0], a[1]], b: [b[0], b[1]], dashed } : { a: [a[0], a[1]], b: [b[0], b[1]] };
  if (strokeSegments(stroke).every((k) => same.has(k))) return { ok: true, drawing: d, changed: false };
  return { ok: true, drawing: { ...d, strokes: [...d.strokes, stroke] }, changed: true };
}

/** Index of the most recent stroke that covers the unit segment, or -1. */
export function strokeIndexAt(d: Drawing, key: SegKey): number {
  for (let i = d.strokes.length - 1; i >= 0; i--) if (strokeSegments(d.strokes[i]).includes(key)) return i;
  return -1;
}

/** Removes the most recent stroke covering the unit segment; null if none does. */
export function removeStrokeAt(d: Drawing, key: SegKey): Drawing | null {
  const i = strokeIndexAt(d, key);
  if (i < 0) return null;
  return { ...d, strokes: d.strokes.filter((_, j) => j !== i) };
}

export function clearDrawing(d: Drawing): Drawing {
  return { ...d, strokes: [] };
}

function distToSegment(p: readonly [number, number], a: Node2, b: Node2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Unit segment closest to a point (sheet units), within maxDist; null if none. */
export function nearestSegment(segs: Iterable<SegKey>, p: readonly [number, number], maxDist: number): SegKey | null {
  let best: SegKey | null = null;
  let bestD = maxDist;
  for (const k of segs) {
    const [a, b] = segEndpoints(k);
    const d = distToSegment(p, a, b);
    if (d <= bestD) {
      bestD = d;
      best = k;
    }
  }
  return best;
}
