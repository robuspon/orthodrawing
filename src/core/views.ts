/**
 * Orthographic views (European / first-angle system).
 *
 * 2D view coordinates (u to the right, v up), with W×H the view frame:
 *   front: looking towards +y.  (u, v) = (x, z)        frame nx × nz
 *   top:   looking towards -z.  (u, v) = (x, y)        frame nx × ny
 *          (front of the piece at the bottom, back next to the front view)
 *   left:  looking towards +x.  (u, v) = (ny - y, z)   frame ny × nz
 *          (front of the piece on the right, back next to the front view)
 *   right: looking towards -x.  (u, v) = (y, z)        frame ny × nz
 *          (front of the piece on the left, back next to the front view)
 *
 * An exercise asks for the front view, the top view and one profile: the
 * left one (placed to the right of the front view) or the right one (placed
 * to its left). The third view slot is called "profile" and its projection
 * depends on that choice.
 *
 * Visible edges: for each candidate unit segment we sample one point at each
 * side, cast a ray along the view direction and compare what is hit (nothing,
 * or a plane given by its normal and offset). Different results => edge.
 * Sample points are taken at 37% of the segment (not its midpoint) so that
 * samples next to a diagonal never fall on the crossing diagonal.
 *
 * Hidden edges: 3D feature edges of the solid (creases and boundaries of the
 * union) projected onto the view, minus the visible ones.
 */
import { type Piece, castAxisRay, occupiedAt, type PieceHit } from './piece';
import type { Vec3 } from './shapes';
import { type Dir, type Node2, type SegKey, type SegSet, keyFromNodes, segEndpoints, segKey } from './segments';

/** The three views of an exercise. */
export type ViewKind = 'front' | 'top' | 'profile';
export const VIEW_KINDS: readonly ViewKind[] = ['front', 'top', 'profile'];
/** Which profile an exercise asks for. */
export type ProfileSide = 'left' | 'right';
export const DEFAULT_PROFILE: ProfileSide = 'left';
/** A direction of projection. */
export type Projection = 'front' | 'top' | 'left' | 'right';

export function otherSide(side: ProfileSide): ProfileSide {
  return side === 'left' ? 'right' : 'left';
}

/** Projection shown in a view slot. */
export function projectionOf(kind: ViewKind, side: ProfileSide): Projection {
  return kind === 'profile' ? side : kind;
}

export interface View {
  projection: Projection;
  /** Frame size (units) of the view: the projection of the whole grid. */
  width: number;
  height: number;
  visible: SegSet;
  hidden: SegSet;
}

export type Views = Record<ViewKind, View>;

export function viewFrame(p: Piece, kind: Projection): { width: number; height: number } {
  switch (kind) {
    case 'front': return { width: p.nx, height: p.nz };
    case 'top': return { width: p.nx, height: p.ny };
    case 'left':
    case 'right': return { width: p.ny, height: p.nz };
  }
}

/** Projects a 3D point onto the 2D coordinates of a view. */
export function projectPoint(p: Piece, kind: Projection, pt: Vec3): Node2 {
  switch (kind) {
    case 'front': return [pt[0], pt[2]];
    case 'top': return [pt[0], pt[1]];
    case 'left': return [p.ny - pt[1], pt[2]];
    case 'right': return [pt[1], pt[2]];
  }
}

/** Ray through the 2D view point (u,v), starting outside the grid. */
function viewRay(p: Piece, kind: Projection, u: number, v: number): { origin: Vec3; dir: Vec3 } {
  switch (kind) {
    case 'front': return { origin: [u, -1, v], dir: [0, 1, 0] };
    case 'top': return { origin: [u, v, p.nz + 1], dir: [0, 0, -1] };
    case 'left': return { origin: [-1, p.ny - u, v], dir: [1, 0, 0] };
    case 'right': return { origin: [p.nx + 1, u, v], dir: [-1, 0, 0] };
  }
}

const SAMPLE_T = 0.37;
const SAMPLE_OFFSET = 0.01;

function sameSurface(a: PieceHit | null, b: PieceHit | null): boolean {
  if (!a || !b) return a === b;
  const tol = 1e-6;
  return (
    Math.abs(a.normal[0] - b.normal[0]) < tol &&
    Math.abs(a.normal[1] - b.normal[1]) < tol &&
    Math.abs(a.normal[2] - b.normal[2]) < tol &&
    Math.abs(a.planeOffset - b.planeOffset) < tol
  );
}

/** All unit segments of a W×H frame. */
export function candidateSegments(width: number, height: number): SegKey[] {
  const out: SegKey[] = [];
  for (let y = 0; y <= height; y++)
    for (let x = 0; x <= width; x++) {
      if (x < width) out.push(segKey(x, y, 'h'));
      if (y < height) out.push(segKey(x, y, 'v'));
      if (x < width && y < height) out.push(segKey(x, y, 'p'), segKey(x, y, 'n'));
    }
  return out;
}

const PERP: Record<Dir, Node2> = {
  h: [0, 1],
  v: [1, 0],
  p: [Math.SQRT1_2, -Math.SQRT1_2],
  n: [Math.SQRT1_2, Math.SQRT1_2],
};

/** True if the unit segment is a visible edge in the given view. */
export function isVisibleEdge(p: Piece, kind: Projection, key: SegKey): boolean {
  const [a, b] = segEndpoints(key);
  const dir = key.slice(key.lastIndexOf(',') + 1) as Dir;
  const mx = a[0] + (b[0] - a[0]) * SAMPLE_T;
  const my = a[1] + (b[1] - a[1]) * SAMPLE_T;
  const [px, py] = PERP[dir];
  const hit = (s: number) => {
    const r = viewRay(p, kind, mx + px * SAMPLE_OFFSET * s, my + py * SAMPLE_OFFSET * s);
    return castAxisRay(p, r.origin, r.dir);
  };
  return !sameSurface(hit(1), hit(-1));
}

export interface Edge3 {
  a: Vec3;
  b: Vec3;
}

/** Unit direction steps of candidate 3D edges: axis edges and face diagonals. */
const EDGE_STEPS: readonly Vec3[] = [
  [1, 0, 0], [0, 1, 0], [0, 0, 1],
  [1, 1, 0], [1, -1, 0],
  [1, 0, 1], [1, 0, -1],
  [0, 1, 1], [0, 1, -1],
];

const RING = 16;
const RING_RADIUS = 0.01;

function normalizeVec(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
}

function anyPerpendicular(d: Vec3): [Vec3, Vec3] {
  const helper: Vec3 = Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const e1 = normalizeVec([
    d[1] * helper[2] - d[2] * helper[1],
    d[2] * helper[0] - d[0] * helper[2],
    d[0] * helper[1] - d[1] * helper[0],
  ]);
  const e2: Vec3 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
  return [e1, e2];
}

/**
 * True if the 3D segment a-b is a feature edge of the solid: around a point
 * of the segment, the solid is neither empty, full, nor a flat half-space.
 * Samples on a small ring perpendicular to the segment; all planes through
 * candidate edges are at multiples of 45° in that ring, and the samples sit
 * between them.
 */
function isFeatureEdge(p: Piece, a: Vec3, b: Vec3): boolean {
  const d = normalizeVec([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const [e1, e2] = anyPerpendicular(d);
  const c: Vec3 = [a[0] + (b[0] - a[0]) * SAMPLE_T, a[1] + (b[1] - a[1]) * SAMPLE_T, a[2] + (b[2] - a[2]) * SAMPLE_T];
  const occ: boolean[] = [];
  for (let i = 0; i < RING; i++) {
    const ang = ((i + 0.5) * 2 * Math.PI) / RING;
    const cs = Math.cos(ang) * RING_RADIUS;
    const sn = Math.sin(ang) * RING_RADIUS;
    occ.push(occupiedAt(p, [c[0] + e1[0] * cs + e2[0] * sn, c[1] + e1[1] * cs + e2[1] * sn, c[2] + e1[2] * cs + e2[2] * sn]));
  }
  const count = occ.filter(Boolean).length;
  if (count === 0 || count === RING) return false;
  if (count !== RING / 2) return true;
  // Flat if the occupied samples form one contiguous half-circle.
  let transitions = 0;
  for (let i = 0; i < RING; i++) if (occ[i] !== occ[(i + 1) % RING]) transitions++;
  return transitions !== 2;
}

/** All 3D feature edges of the piece, as unit edges / face diagonals. */
export function featureEdges(p: Piece): Edge3[] {
  const out: Edge3[] = [];
  for (let z = 0; z <= p.nz; z++)
    for (let y = 0; y <= p.ny; y++)
      for (let x = 0; x <= p.nx; x++)
        for (const s of EDGE_STEPS) {
          const a: Vec3 = [x, y, z];
          const b: Vec3 = [x + s[0], y + s[1], z + s[2]];
          if (b[0] < 0 || b[1] < 0 || b[2] < 0 || b[0] > p.nx || b[1] > p.ny || b[2] > p.nz) continue;
          if (isFeatureEdge(p, a, b)) out.push({ a, b });
        }
  return out;
}

/** Projection of all 3D feature edges onto a view (visible or not). */
export function projectedEdges(p: Piece, kind: Projection, edges: Edge3[] = featureEdges(p)): SegSet {
  const out: SegSet = new Set();
  for (const e of edges) {
    const k = keyFromNodes(projectPoint(p, kind, e.a), projectPoint(p, kind, e.b));
    if (k) out.add(k); // null when the edge is parallel to the view direction
  }
  return out;
}

export function computeView(p: Piece, kind: Projection, edges?: Edge3[]): View {
  const { width, height } = viewFrame(p, kind);
  const visible: SegSet = new Set();
  for (const k of candidateSegments(width, height)) if (isVisibleEdge(p, kind, k)) visible.add(k);
  const hidden: SegSet = new Set();
  for (const k of projectedEdges(p, kind, edges ?? featureEdges(p))) if (!visible.has(k)) hidden.add(k);
  return { projection: kind, width, height, visible, hidden };
}

export function computeViews(p: Piece, side: ProfileSide = DEFAULT_PROFILE): Views {
  const edges = featureEdges(p);
  return {
    front: computeView(p, 'front', edges),
    top: computeView(p, 'top', edges),
    profile: computeView(p, side, edges),
  };
}
