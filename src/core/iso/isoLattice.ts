/**
 * Isometric (triangular) lattice for drawing an isometric perspective.
 *
 * Lattice coordinates (p, q): node (p, q) sits on screen at p·A + q·B, with
 * A = (cos 30°, 1/2) (right and up) and B = (−cos 30°, 1/2) (left and up),
 * so A + B = (0, 1) is straight up. Every edge is one unit long on screen.
 *
 * Six line directions go through the lattice nodes:
 *   unit (length 1):  a = (1,0)   b = (0,1)   c = (1,1)
 *   long (length √3): d = (2,1)   e = (1,2)   f = (1,−1)
 * The long ones are the inclined edges of the wedges (and the horizontal
 * diagonals, which no current shape produces).
 *
 * Two of these lines can cross away from the nodes, at 1/2 or 1/3 of a
 * segment, so an edge may be hidden only in part. Everything is therefore
 * stored on a fine lattice, FINE times denser: a line from node to node in
 * direction `dir` is split into FINE pieces, each one a step `dir` between
 * fine nodes. A piece is identified by the key "P,Q,dir" of its start, the
 * end being start + step.
 */
import type { Node2 } from '../segments';

export type IsoDir = 'a' | 'b' | 'c' | 'd' | 'e' | 'f';
export const ISO_DIRS: readonly IsoDir[] = ['a', 'b', 'c', 'd', 'e', 'f'];

/** Fine nodes per lattice unit. Lines through nodes only cross at 1/2 or 1/3 of a segment. */
export const FINE = 6;

export const ISO_STEP: Record<IsoDir, Node2> = {
  a: [1, 0],
  b: [0, 1],
  c: [1, 1],
  d: [2, 1],
  e: [1, 2],
  f: [1, -1],
};

export type IsoKey = string;
export type IsoSet = Set<IsoKey>;

export const isoKey = (p: number, q: number, dir: IsoDir): IsoKey => `${p},${q},${dir}`;

export interface IsoPiece {
  p: number;
  q: number;
  dir: IsoDir;
}

export function parseIso(key: IsoKey): IsoPiece {
  const [ps, qs, dir] = key.split(',');
  return { p: Number(ps), q: Number(qs), dir: dir as IsoDir };
}

/** Fine endpoints of a piece. */
export function isoEndpoints(key: IsoKey): [Node2, Node2] {
  const { p, q, dir } = parseIso(key);
  const [dp, dq] = ISO_STEP[dir];
  return [[p, q], [p + dp, q + dq]];
}

/** Direction and signed number of steps from a to b (fine or lattice nodes alike), or null. */
export function isoDirection(a: Node2, b: Node2): { dir: IsoDir; steps: number } | null {
  const dp = b[0] - a[0];
  const dq = b[1] - a[1];
  if (dp === 0 && dq === 0) return null;
  for (const dir of ISO_DIRS) {
    const [sp, sq] = ISO_STEP[dir];
    // (dp, dq) = k·(sp, sq) for a non-zero integer k
    if (dp * sq !== dq * sp) continue;
    const k = sp !== 0 ? dp / sp : dq / sq;
    if (Number.isInteger(k) && k !== 0) return { dir, steps: k };
  }
  return null;
}

export const isValidIsoDirection = (a: Node2, b: Node2): boolean => isoDirection(a, b) !== null;

/** Fine pieces of the straight line between two fine nodes; null if the direction is not a lattice one. */
export function decomposeFine(a: Node2, b: Node2): IsoKey[] | null {
  const d = isoDirection(a, b);
  if (!d) return null;
  const [sp, sq] = ISO_STEP[d.dir];
  const start: Node2 = d.steps > 0 ? a : b;
  const out: IsoKey[] = [];
  for (let i = 0; i < Math.abs(d.steps); i++) out.push(isoKey(start[0] + sp * i, start[1] + sq * i, d.dir));
  return out;
}

/** Converts a lattice node (multiples of 1/FINE allowed) to a fine node. */
export function toFine(n: Node2): Node2 {
  const p = Math.round(n[0] * FINE);
  const q = Math.round(n[1] * FINE);
  if (Math.abs(p - n[0] * FINE) > 1e-6 || Math.abs(q - n[1] * FINE) > 1e-6) {
    throw new RangeError(`Not a fine lattice node: ${n[0]},${n[1]}`);
  }
  return [p, q];
}

export const fromFine = (n: Node2): Node2 => [n[0] / FINE, n[1] / FINE];

/** Fine pieces of the straight line between two lattice nodes; null if the direction is not a lattice one. */
export function decomposeIso(a: Node2, b: Node2): IsoKey[] | null {
  return decomposeFine(toFine(a), toFine(b));
}

const COS30 = Math.sqrt(3) / 2;

/** Screen position (x right, y up; unit = one lattice edge) of a lattice point. */
export function isoToScreen(p: number, q: number): [number, number] {
  return [COS30 * (p - q), (p + q) / 2];
}

/** Lattice point (real coordinates) at a screen position. */
export function screenToIso(x: number, y: number): [number, number] {
  const d = x / COS30; // p − q
  const s = 2 * y; // p + q
  return [(s + d) / 2, (s - d) / 2];
}

export function translateIso(set: Iterable<IsoKey>, dp: number, dq: number): IsoSet {
  const out: IsoSet = new Set();
  for (const k of set) {
    const { p, q, dir } = parseIso(k);
    out.add(isoKey(p + dp, q + dq, dir));
  }
  return out;
}

export interface IsoBox {
  minP: number;
  minQ: number;
  maxP: number;
  maxQ: number;
}

/** Bounding box (fine lattice coordinates) of the pieces' nodes, or null for an empty set. */
export function isoBBox(set: Iterable<IsoKey>): IsoBox | null {
  let b: IsoBox | null = null;
  for (const k of set) {
    for (const [p, q] of isoEndpoints(k)) {
      if (!b) b = { minP: p, minQ: q, maxP: p, maxQ: q };
      else {
        b.minP = Math.min(b.minP, p);
        b.minQ = Math.min(b.minQ, q);
        b.maxP = Math.max(b.maxP, p);
        b.maxQ = Math.max(b.maxQ, q);
      }
    }
  }
  return b;
}

/** Translates the set so that its bounding box starts at (0,0). */
export function normalizeIso(set: Iterable<IsoKey>): IsoSet {
  const b = isoBBox(set);
  return b ? translateIso(set, -b.minP, -b.minQ) : new Set();
}

/** Horizontal mirror on screen: swaps p and q (a ↔ b, d ↔ e, f reversed). */
export function mirrorIso(set: Iterable<IsoKey>): IsoSet {
  const out: IsoSet = new Set();
  for (const k of set) {
    const [a, b] = isoEndpoints(k);
    for (const piece of decomposeFine([a[1], a[0]], [b[1], b[0]])!) out.add(piece);
  }
  return out;
}

/** A maximal straight line made of contiguous pieces (fine endpoints). */
export interface IsoLine {
  dir: IsoDir;
  from: Node2;
  to: Node2;
  /** Number of fine pieces. */
  length: number;
}

/**
 * Joins contiguous collinear pieces into maximal lines, for drawing and for
 * counting mistakes as lines rather than pieces.
 */
export function isoLines(set: Iterable<IsoKey>): IsoLine[] {
  const pieces = new Set(set);
  const out: IsoLine[] = [];
  for (const k of [...pieces].sort()) {
    if (!pieces.has(k)) continue;
    const { p, q, dir } = parseIso(k);
    const [sp, sq] = ISO_STEP[dir];
    let p0 = p, q0 = q;
    while (pieces.has(isoKey(p0 - sp, q0 - sq, dir))) { p0 -= sp; q0 -= sq; }
    let n = 0;
    while (pieces.has(isoKey(p0 + sp * n, q0 + sq * n, dir))) {
      pieces.delete(isoKey(p0 + sp * n, q0 + sq * n, dir));
      n++;
    }
    out.push({ dir, from: [p0, q0], to: [p0 + sp * n, q0 + sq * n], length: n });
  }
  return out.sort((x, y) => x.from[0] - y.from[0] || x.from[1] - y.from[1] || x.dir.localeCompare(y.dir));
}

/**
 * Lattice translation (fine units, whole lattice steps) that puts the pieces
 * `margin` units inside the left and bottom edges of an isometric sheet
 * (whose node (0,0) is its bottom-left corner). Null for an empty set.
 */
export function sheetOffset(set: Iterable<IsoKey>, margin: number): Node2 | null {
  // Columns d = p − q (x = cos30·d) and rows s = p + q (y = s/2) of the nodes.
  let minD = Infinity;
  let minS = Infinity;
  for (const k of set)
    for (const [p, q] of isoEndpoints(k)) {
      minD = Math.min(minD, p - q);
      minS = Math.min(minS, p + q);
    }
  if (minD === Infinity) return null;
  const dd = margin - Math.floor(minD / FINE);
  let ds = 2 * margin - Math.floor(minS / FINE);
  // A lattice step changes d and s by the same parity.
  if ((dd + ds) % 2 !== 0) ds += 1;
  return [((ds + dd) / 2) * FINE, ((ds - dd) / 2) * FINE];
}
