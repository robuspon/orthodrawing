/**
 * Student drawing on the 2D sheet. The drawing keeps the strokes as drawn
 * (so a right click can delete "the line I drew"); the graded content is the
 * union of their unit segments, with overlaps and duplicates merged.
 * Each unit segment takes the line type (solid or dashed) of the most recent
 * stroke covering it, so drawing over a line with the other type changes it.
 *
 * A drawing lives on a node lattice (lattice.ts): the square one of the views
 * (default) or the isometric one. Strokes join lattice nodes; segment keys
 * are those of the lattice.
 */
import { type Lattice, type LatticeKind, getLattice, isoSheetWidth } from './lattice';
import type { Piece } from './piece';
import type { Node2, SegKey, SegSet } from './segments';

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
  /** Sheet size, in sheet units (see lattice.ts). */
  readonly width: number;
  readonly height: number;
  readonly strokes: readonly Stroke[];
  /** Absent means square. */
  readonly lattice?: LatticeKind;
}

export const latticeOf = (d: Pick<Drawing, 'lattice'>): Lattice => getLattice(d.lattice);

/** Extra room (units) around the three views on the sheet, at the least. */
export const SHEET_MARGIN = 4;
/** Separation (units) between views that the sheet leaves room for. */
const ROOMY_GAP = 2;
/** Smallest sheet (units), so that small pieces still get room to work. */
const MIN_SHEET_WIDTH = 12;
const MIN_SHEET_HEIGHT = 10;

/**
 * Sheet for the three views: the views fit with two units between them even
 * if the front view starts anywhere in the first third of the sheet (from the
 * top left), i.e. the views take at most two thirds of each side.
 */
export function sheetSizeFor(p: Pick<Piece, 'nx' | 'ny' | 'nz'>): { width: number; height: number } {
  const side = (views: number, min: number) => Math.max(Math.ceil(1.5 * (views + ROOMY_GAP)), views + SHEET_MARGIN, min);
  return { width: side(p.nx + p.ny, MIN_SHEET_WIDTH), height: side(p.nz + p.ny, MIN_SHEET_HEIGHT) };
}

/** Margin (units) around the isometric perspective of the piece on its sheet. */
export const ISO_SHEET_MARGIN = 2;

/** Isometric sheet with room for the perspective of the piece and a margin all round. */
const ISO_MIN_COLS = 6;
const ISO_MIN_ROWS = 5;

export function isoSheetSizeFor(p: Pick<Piece, 'nx' | 'ny' | 'nz'>): { width: number; height: number } {
  // The perspective spans nx + ny lattice columns and (nx + ny)/2 + nz units in height;
  // small pieces still get a sheet big enough to work on comfortably.
  return {
    width: isoSheetWidth(Math.max(p.nx + p.ny, ISO_MIN_COLS) + 2 * ISO_SHEET_MARGIN),
    height: Math.max(Math.ceil((p.nx + p.ny) / 2) + p.nz, ISO_MIN_ROWS) + 2 * ISO_SHEET_MARGIN,
  };
}

export function createDrawing(width: number, height: number, lattice: LatticeKind = 'square'): Drawing {
  return lattice === 'square' ? { width, height, strokes: [] } : { width, height, strokes: [], lattice };
}

export function inSheet(d: Pick<Drawing, 'width' | 'height' | 'lattice'>, n: Node2): boolean {
  return latticeOf(d).inSheet(d.width, d.height, n);
}

/**
 * Node nearest to a point in sheet units: a grid node of the sheet, or one of
 * the extra points given (crossings with drawn lines), whichever is closer.
 */
export function snapToNode(d: Pick<Drawing, 'width' | 'height' | 'lattice'>, x: number, y: number, extra: readonly Node2[] = []): Node2 {
  const lat = latticeOf(d);
  let best = lat.nearestNode(d.width, d.height, x, y);
  let [bx, by] = lat.toScreen(best);
  let bestD = Math.hypot(bx - x, by - y);
  for (const n of extra) {
    [bx, by] = lat.toScreen(n);
    const dist = Math.hypot(bx - x, by - y);
    if (dist < bestD) {
      bestD = dist;
      best = n;
    }
  }
  return best;
}

/**
 * Points between grid nodes where a line may start or end: crossings of drawn
 * lines and, while drawing from `from`, crossings of the new line with them.
 */
export function snapPoints(d: Drawing, from?: Node2): Node2[] {
  return latticeOf(d).crossings(drawingSegments(d), from);
}

export const strokeSegments = (s: Stroke, lattice: Lattice = getLattice()): SegKey[] => lattice.decompose(s.a, s.b) ?? [];

export function drawingSegments(d: Drawing): SegSet {
  const lat = latticeOf(d);
  const out: SegSet = new Set();
  for (const s of d.strokes) for (const k of strokeSegments(s, lat)) out.add(k);
  return out;
}

export function drawnLines(d: Drawing): DrawnLines {
  const lat = latticeOf(d);
  const style = new Map<SegKey, boolean>();
  for (const s of d.strokes) for (const k of strokeSegments(s, lat)) style.set(k, !!s.dashed);
  const out: DrawnLines = { solid: new Set(), dashed: new Set() };
  for (const [k, dashed] of style) (dashed ? out.dashed : out.solid).add(k);
  return out;
}

export type StrokeProblem = 'zero-length' | 'invalid-direction' | 'outside';

export function strokeProblem(d: Drawing, a: Node2, b: Node2): StrokeProblem | null {
  if (a[0] === b[0] && a[1] === b[1]) return 'zero-length';
  if (!inSheet(d, a) || !inSheet(d, b)) return 'outside';
  if (!latticeOf(d).isValidDirection(a, b)) return 'invalid-direction';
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
  if (strokeSegments(stroke, latticeOf(d)).every((k) => same.has(k))) return { ok: true, drawing: d, changed: false };
  return { ok: true, drawing: { ...d, strokes: [...d.strokes, stroke] }, changed: true };
}

/** Index of the most recent stroke that covers the unit segment, or -1. */
export function strokeIndexAt(d: Drawing, key: SegKey): number {
  const lat = latticeOf(d);
  for (let i = d.strokes.length - 1; i >= 0; i--) if (strokeSegments(d.strokes[i], lat).includes(key)) return i;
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

function distToSegment(p: readonly [number, number], a: readonly [number, number], b: readonly [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Segment closest to a point (sheet units), within maxDist; null if none. */
export function nearestSegment(segs: Iterable<SegKey>, p: readonly [number, number], maxDist: number, lattice: Lattice = getLattice()): SegKey | null {
  let best: SegKey | null = null;
  let bestD = maxDist;
  for (const k of segs) {
    const [a, b] = lattice.endpoints(k).map((n) => lattice.toScreen(n));
    const d = distToSegment(p, a, b);
    if (d <= bestD) {
      bestD = d;
      best = k;
    }
  }
  return best;
}
