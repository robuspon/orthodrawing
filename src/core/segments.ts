/**
 * Unit segments on an integer node grid (2D). Only four directions exist:
 *   h: (x,y)-(x+1,y)     v: (x,y)-(x,y+1)
 *   p: (x,y)-(x+1,y+1)   (positive slope, "/")
 *   n: (x,y+1)-(x+1,y)   (negative slope, "\")
 * A segment is identified by the key "x,y,dir", where (x,y) is the lower-left
 * corner of its bounding box.
 */

export type Dir = 'h' | 'v' | 'p' | 'n';
export type SegKey = string;
export type SegSet = Set<SegKey>;
export type Node2 = readonly [number, number];

export interface UnitSeg {
  x: number;
  y: number;
  dir: Dir;
}

export const segKey = (x: number, y: number, dir: Dir): SegKey => `${x},${y},${dir}`;

export function parseSeg(key: SegKey): UnitSeg {
  const [xs, ys, dir] = key.split(',');
  return { x: Number(xs), y: Number(ys), dir: dir as Dir };
}

export function segEndpoints(key: SegKey): [Node2, Node2] {
  const { x, y, dir } = parseSeg(key);
  switch (dir) {
    case 'h': return [[x, y], [x + 1, y]];
    case 'v': return [[x, y], [x, y + 1]];
    case 'p': return [[x, y], [x + 1, y + 1]];
    case 'n': return [[x, y + 1], [x + 1, y]];
  }
}

/** Key of the unit segment joining two neighbouring nodes (8-neighbourhood), or null. */
export function keyFromNodes(a: Node2, b: Node2): SegKey | null {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || (dx === 0 && dy === 0)) return null;
  const x = Math.min(a[0], b[0]);
  const y = Math.min(a[1], b[1]);
  if (dy === 0) return segKey(x, y, 'h');
  if (dx === 0) return segKey(x, y, 'v');
  return segKey(x, y, dx === dy ? 'p' : 'n');
}

/** True if the segment a-b is horizontal, vertical or at 45°, with non-zero length. */
export function isValidDirection(a: Node2, b: Node2): boolean {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) return false;
  return dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy);
}

/** Decomposes a straight segment between two nodes into unit segments; null if the direction is invalid. */
export function decompose(a: Node2, b: Node2): SegKey[] | null {
  if (!isValidDirection(a, b)) return null;
  const steps = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
  const sx = Math.sign(b[0] - a[0]);
  const sy = Math.sign(b[1] - a[1]);
  const out: SegKey[] = [];
  for (let i = 0; i < steps; i++) {
    out.push(keyFromNodes([a[0] + sx * i, a[1] + sy * i], [a[0] + sx * (i + 1), a[1] + sy * (i + 1)])!);
  }
  return out;
}

export type NodeMap = (n: Node2) => Node2;

/** Applies a node mapping (translation, reflection, rotation...) to every segment. */
export function mapSegments(set: Iterable<SegKey>, f: NodeMap): SegSet {
  const out: SegSet = new Set();
  for (const k of set) {
    const [a, b] = segEndpoints(k);
    const key = keyFromNodes(f(a), f(b));
    if (key) out.add(key);
  }
  return out;
}

export function translate(set: Iterable<SegKey>, dx: number, dy: number): SegSet {
  return mapSegments(set, ([x, y]) => [x + dx, y + dy]);
}

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Bounding box of the segments' nodes, or null for an empty set. */
export function bbox(set: Iterable<SegKey>): BBox | null {
  let b: BBox | null = null;
  for (const k of set) {
    for (const [x, y] of segEndpoints(k)) {
      if (!b) b = { minX: x, minY: y, maxX: x, maxY: y };
      else {
        b.minX = Math.min(b.minX, x);
        b.minY = Math.min(b.minY, y);
        b.maxX = Math.max(b.maxX, x);
        b.maxY = Math.max(b.maxY, y);
      }
    }
  }
  return b;
}

/** Translates the set so that its bounding box starts at (0,0). */
export function normalize(set: Iterable<SegKey>): SegSet {
  const b = bbox(set);
  return b ? translate(set, -b.minX, -b.minY) : new Set();
}

export function difference(a: Iterable<SegKey>, b: ReadonlySet<SegKey>): SegSet {
  const out: SegSet = new Set();
  for (const k of a) if (!b.has(k)) out.add(k);
  return out;
}

export function setsEqual(a: ReadonlySet<SegKey>, b: ReadonlySet<SegKey>): boolean {
  if (a.size !== b.size) return false;
  for (const k of a) if (!b.has(k)) return false;
  return true;
}

export const sortedKeys = (set: Iterable<SegKey>): SegKey[] => [...set].sort();
