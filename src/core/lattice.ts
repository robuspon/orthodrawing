/**
 * Node lattices of the drawing sheet. Sheet ("screen") coordinates have x to
 * the right and y up, one unit per grid edge; the sheet is the rectangle
 * [0, width] × [0, height].
 *
 *   square: nodes at integer (x, y); lines horizontal, vertical or at 45°
 *           (unit segments, segments.ts). Node coordinates = sheet coordinates.
 *   iso:    triangular lattice of the isometric perspective (isoLattice.ts).
 *           Node (p, q) is on the sheet at isoToScreen(p, q); node (0, 0) is
 *           the bottom-left corner. Lines go along the three axes (vertical
 *           and ±30°) or along the wedge slopes (±60°), stored as fine
 *           pieces. Horizontal lines (direction f) are not offered: no
 *           piece edge looks like that, and they invite drawing the width
 *           horizontally as in an oblique perspective. A line may also end where it crosses a
 *           line already drawn (at 1/2 or 1/3 of a segment): those crossing
 *           points are offered for snapping too.
 */
import {
  FINE,
  type IsoDir,
  decomposeIso,
  fromFine,
  isoDirection,
  isoEndpoints,
  isoToScreen,
  parseIso,
  screenToIso,
  toFine,
} from './iso/isoLattice';
import { type Node2, type SegKey, decompose, isValidDirection, segEndpoints } from './segments';

export type LatticeKind = 'square' | 'iso';

export interface Lattice {
  readonly kind: LatticeKind;
  /** Sheet position of a node. */
  toScreen(n: Node2): [number, number];
  /** Grid nodes inside a width × height sheet (for the background dots). */
  nodes(width: number, height: number): Node2[];
  /** True if the node lies on the sheet. */
  inSheet(width: number, height: number, n: Node2): boolean;
  /** Grid node of the sheet nearest to a sheet position. */
  nearestNode(width: number, height: number, x: number, y: number): Node2;
  /**
   * Extra snapping points between grid nodes: where two drawn segments cross
   * and, with a line started at `from`, where that line (in any allowed
   * direction) would cross a drawn segment.
   */
  crossings(segs: Iterable<SegKey>, from?: Node2): Node2[];
  isValidDirection(a: Node2, b: Node2): boolean;
  /** Segment keys of the straight line a-b; null if its direction is not allowed. */
  decompose(a: Node2, b: Node2): SegKey[] | null;
  /** Node coordinates of a segment's ends. */
  endpoints(key: SegKey): [Node2, Node2];
}

const EPS = 1e-9;

export const SQUARE: Lattice = {
  kind: 'square',
  toScreen: (n) => [n[0], n[1]],
  nodes(width, height) {
    const out: Node2[] = [];
    for (let y = 0; y <= height; y++) for (let x = 0; x <= width; x++) out.push([x, y]);
    return out;
  },
  inSheet: (width, height, n) => n[0] >= 0 && n[1] >= 0 && n[0] <= width && n[1] <= height,
  nearestNode: (width, height, x, y) => [Math.min(Math.max(Math.round(x), 0), width), Math.min(Math.max(Math.round(y), 0), height)],
  crossings: () => [],
  isValidDirection,
  decompose,
  endpoints: segEndpoints,
};

const COS30 = Math.sqrt(3) / 2;

function isoInSheet(width: number, height: number, n: Node2): boolean {
  const [x, y] = isoToScreen(n[0], n[1]);
  return x >= -EPS && y >= -EPS && x <= width + EPS && y <= height + EPS;
}

/** Directions a line may take on the isometric sheet (see above). */
export const ISO_SHEET_DIRS: readonly IsoDir[] = ['a', 'b', 'c', 'd', 'e'];

/** Direction of a line drawn on the isometric sheet from a to b, or null if not allowed. */
export function isoStrokeDir(a: Node2, b: Node2): IsoDir | null {
  if (!isFineNode(a) || !isFineNode(b)) return null;
  const d = isoDirection(toFine(a), toFine(b));
  return d && ISO_SHEET_DIRS.includes(d.dir) ? d.dir : null;
}

/** True if the point (lattice coordinates) is a node of the fine lattice. */
function isFineNode(n: Node2): boolean {
  return n.every((c) => Math.abs(c * FINE - Math.round(c * FINE)) < 1e-6);
}

export const ISO: Lattice = {
  kind: 'iso',
  toScreen: (n) => isoToScreen(n[0], n[1]),
  nodes(width, height) {
    // x = cos30·(p − q), y = (p + q)/2: walk the columns d = p − q and rows s = p + q of equal parity.
    const out: Node2[] = [];
    const cols = Math.floor(width / COS30 + EPS);
    const rows = Math.floor(2 * height + EPS);
    for (let s = 0; s <= rows; s++)
      for (let d = s % 2; d <= cols; d += 2) out.push([(s + d) / 2, (s - d) / 2]);
    return out;
  },
  inSheet: isoInSheet,
  nearestNode(width, height, x, y) {
    const cx = Math.min(Math.max(x, 0), width);
    const cy = Math.min(Math.max(y, 0), height);
    const [p, q] = screenToIso(cx, cy);
    let best: Node2 = [0, 0];
    let bestD = Infinity;
    for (let i = Math.floor(p) - 1; i <= Math.ceil(p) + 1; i++)
      for (let j = Math.floor(q) - 1; j <= Math.ceil(q) + 1; j++) {
        if (!isoInSheet(width, height, [i, j])) continue;
        const [sx, sy] = isoToScreen(i, j);
        const d = Math.hypot(sx - cx, sy - cy);
        if (d < bestD) {
          bestD = d;
          best = [i, j];
        }
      }
    return best;
  },
  crossings(segs, from) {
    // Directions of the drawn pieces at each fine node that is not a grid node.
    const dirsAt = new Map<string, Set<IsoDir>>();
    for (const k of segs) {
      const { dir } = parseIso(k);
      for (const [P, Q] of isoEndpoints(k)) {
        if (P % FINE === 0 && Q % FINE === 0) continue;
        const id = `${P},${Q}`;
        if (!dirsAt.has(id)) dirsAt.set(id, new Set());
        dirsAt.get(id)!.add(dir);
      }
    }
    const start = from && isFineNode(from) ? toFine(from) : null;
    const out: Node2[] = [];
    for (const [id, dirs] of dirsAt) {
      const [P, Q] = id.split(',').map(Number);
      let ok = dirs.size > 1;
      if (!ok && start) {
        const d = isoDirection(start, [P, Q]);
        ok = d !== null && ISO_SHEET_DIRS.includes(d.dir) && !dirs.has(d.dir);
      }
      if (ok) out.push(fromFine([P, Q]));
    }
    return out;
  },
  isValidDirection: (a, b) => isoStrokeDir(a, b) !== null,
  decompose: (a, b) => (isoStrokeDir(a, b) ? decomposeIso(a, b) : null),
  endpoints(key) {
    const [a, b] = isoEndpoints(key);
    return [fromFine(a), fromFine(b)];
  },
};

export function getLattice(kind: LatticeKind = 'square'): Lattice {
  return kind === 'iso' ? ISO : SQUARE;
}

/** Sheet width for `columns` columns of the isometric lattice. */
export const isoSheetWidth = (columns: number): number => columns * COS30;
