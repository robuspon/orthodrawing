/**
 * Isometric perspective of a piece, seen from the front, from above and from
 * the side of the profile the exercise asks for:
 *   left profile:  eye towards (−1, −1, +1): faces x−, y− and z+ are seen.
 *   right profile: eye towards (+1, −1, +1): faces x+, y− and z+ are seen.
 *
 * Each side uses a frame (a, b, c) where a goes right and up on screen, b
 * left and up, and c straight up:
 *   left:  (a, b, c) = (x, y, z)        the front face is on the right
 *   right: (a, b, c) = (y, nx − x, z)   the front face is on the left
 * A point projects onto the lattice node (p, q) = (a + c, b + c) (see
 * isoLattice.ts), and its depth (larger = further from the eye) is a + b − c.
 *
 * Visible edges work as in the orthographic views (views.ts): for each fine
 * piece that is the projection of a 3D feature edge, one ray is cast on each
 * side of it; different first surfaces hit => visible edge. Hidden edges are
 * the other pieces of projected feature edges. A silhouette is always made of
 * feature edges, so no other candidate is needed.
 */
import { type Piece, castRay, forEachFilled, type PieceHit } from '../piece';
import { getShape } from '../shapes';
import type { SolidShapeId, Vec3 } from '../shapes';
import type { Node2 } from '../segments';
import { DEFAULT_PROFILE, type ProfileSide, featureEdges, type Edge3 } from '../views';
import { FINE, type IsoKey, type IsoSet, decomposeFine, isoEndpoints, isoToScreen, screenToIso } from './isoLattice';

export interface IsoView {
  side: ProfileSide;
  /** Fine pieces (see isoLattice.ts), in the lattice coordinates of the grid (not normalized). */
  visible: IsoSet;
  hidden: IsoSet;
}

/** (x, y, z) → (a, b, c) frame of the side. */
function toFrame(p: Piece, side: ProfileSide, pt: Vec3): Vec3 {
  return side === 'left' ? [pt[0], pt[1], pt[2]] : [pt[1], p.nx - pt[0], pt[2]];
}

/** (a, b, c) frame of the side → (x, y, z). */
function fromFrame(p: Piece, side: ProfileSide, f: Vec3): Vec3 {
  return side === 'left' ? [f[0], f[1], f[2]] : [p.nx - f[1], f[0], f[2]];
}

/** Lattice node (real coordinates) of a 3D point. */
export function isoProjectPoint(p: Piece, side: ProfileSide, pt: Vec3): Node2 {
  const [a, b, c] = toFrame(p, side, pt);
  return [a + c, b + c];
}

/** Fine pieces of the projections of the given 3D edges. */
export function isoProjectedEdges(p: Piece, side: ProfileSide, edges: Edge3[] = featureEdges(p)): IsoSet {
  const out: IsoSet = new Set();
  const fine = (n: Node2): Node2 => [Math.round(n[0] * FINE), Math.round(n[1] * FINE)];
  for (const e of edges) {
    const pieces = decomposeFine(fine(isoProjectPoint(p, side, e.a)), fine(isoProjectPoint(p, side, e.b)));
    // Every candidate edge direction projects onto a lattice direction (none is parallel to the view).
    if (!pieces) throw new Error('Edge with no isometric direction');
    for (const k of pieces) out.add(k);
  }
  return out;
}

/** First surface seen through the lattice point (u, v) (real coordinates). */
function surfaceAt(p: Piece, side: ProfileSide, u: number, v: number): PieceHit | null {
  // Points (u − s, v − s, s) of the frame all project onto (u, v); s grows towards the eye.
  const s = p.nx + p.ny + p.nz + 2;
  const origin = fromFrame(p, side, [u - s, v - s, s]);
  const ahead = fromFrame(p, side, [u - s + 1, v - s + 1, s - 1]);
  return castRay(p, origin, [ahead[0] - origin[0], ahead[1] - origin[1], ahead[2] - origin[2]]);
}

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

/** Where along a piece the samples are taken: away from its ends, where other lines may cross. */
const SAMPLE_T = 0.37;
/** Distance (screen units) of each sample from the line. */
const SAMPLE_OFFSET = 1e-3;

/** True if the fine piece is a visible edge. */
export function isVisibleIsoPiece(p: Piece, side: ProfileSide, key: IsoKey): boolean {
  const [a, b] = isoEndpoints(key);
  const [ax, ay] = isoToScreen(a[0] / FINE, a[1] / FINE);
  const [bx, by] = isoToScreen(b[0] / FINE, b[1] / FINE);
  const mx = ax + (bx - ax) * SAMPLE_T;
  const my = ay + (by - ay) * SAMPLE_T;
  const len = Math.hypot(bx - ax, by - ay);
  const nx = -(by - ay) / len;
  const ny = (bx - ax) / len;
  const hit = (sign: number) => {
    const [u, v] = screenToIso(mx + nx * SAMPLE_OFFSET * sign, my + ny * SAMPLE_OFFSET * sign);
    return surfaceAt(p, side, u, v);
  };
  return !sameSurface(hit(1), hit(-1));
}

export function computeIsoView(p: Piece, side: ProfileSide = DEFAULT_PROFILE, edges: Edge3[] = featureEdges(p)): IsoView {
  const visible: IsoSet = new Set();
  const hidden: IsoSet = new Set();
  for (const k of isoProjectedEdges(p, side, edges)) (isVisibleIsoPiece(p, side, k) ? visible : hidden).add(k);
  return { side, visible, hidden };
}

/**
 * Joints: projections of the edges of each block (cube or wedge) that are
 * not edges of the piece, such as the line between two blocks on a flat face.
 * Drawing them is a typical mistake; grading uses this set to name it.
 */
export function isoJoints(p: Piece, side: ProfileSide = DEFAULT_PROFILE, edges: Edge3[] = featureEdges(p)): IsoSet {
  const blockEdges: Edge3[] = [];
  forEachFilled(p, (x, y, z, s) => {
    for (const f of getShape(s).faces) {
      const v = f.vertices;
      for (let i = 0; i < v.length; i++) {
        const a = v[i];
        const b = v[(i + 1) % v.length];
        blockEdges.push({ a: [a[0] + x, a[1] + y, a[2] + z], b: [b[0] + x, b[1] + y, b[2] + z] });
      }
    }
  });
  const real = isoProjectedEdges(p, side, edges);
  const out: IsoSet = new Set();
  for (const k of isoProjectedEdges(p, side, blockEdges)) if (!real.has(k)) out.add(k);
  return out;
}

/** Direction towards the eye, per side (see the top of this file). */
const EYE: Record<ProfileSide, Vec3> = { left: [-1, -1, 1], right: [1, -1, 1] };

/**
 * Number of wedges whose ramp is seen edge-on from the side: the ramp plane
 * contains the line of sight, so the ramp shows as a line and its inclined
 * edges fall along the width or depth directions. Ramps are always exposed
 * (nothing may be stacked on a wedge), so every one of them counts.
 */
export function edgeOnRamps(p: Piece, side: ProfileSide): number {
  let n = 0;
  forEachFilled(p, (_x, _y, _z, s) => {
    if (isEdgeOnRamp(s, side)) n++;
  });
  return n;
}

/** True if the shape is a wedge whose ramp is seen edge-on from the side. */
export function isEdgeOnRamp(s: SolidShapeId, side: ProfileSide): boolean {
  const shape = getShape(s);
  if (!shape.isWedge) return false;
  const eye = EYE[side];
  const ramp = shape.planes.find((pl) => pl.n[0] !== 0 && pl.n[2] !== 0 || pl.n[1] !== 0 && pl.n[2] !== 0);
  return !!ramp && Math.abs(ramp.n[0] * eye[0] + ramp.n[1] * eye[1] + ramp.n[2] * eye[2]) < 1e-9;
}
