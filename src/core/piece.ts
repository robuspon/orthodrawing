/**
 * Voxel piece model. Axes: x to the right (width), y to the back (depth),
 * z up (height). The front of the piece faces -y.
 * Cell (x,y,z) occupies [x,x+1] × [y,y+1] × [z,z+1].
 */
import {
  type AxisDir,
  type ShapeId,
  type SolidShapeId,
  type Vec3,
  Shape,
  getShape,
  intersectShape,
  isSolidShape,
  shapeContains,
  dot,
} from './shapes';

export const MIN_SIZE = 1;
export const MAX_SIZE = 6;
export const DEFAULT_SIZE = 4;

export interface Piece {
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  /** index = x + nx * (y + ny * z) */
  readonly cells: Uint8Array;
}

export type Cell = readonly [number, number, number];

export function createPiece(nx = DEFAULT_SIZE, ny = DEFAULT_SIZE, nz = DEFAULT_SIZE): Piece {
  for (const n of [nx, ny, nz]) {
    if (!Number.isInteger(n) || n < MIN_SIZE || n > MAX_SIZE) throw new RangeError(`Invalid grid size: ${n}`);
  }
  return { nx, ny, nz, cells: new Uint8Array(nx * ny * nz) };
}

export function clonePiece(p: Piece): Piece {
  return { nx: p.nx, ny: p.ny, nz: p.nz, cells: new Uint8Array(p.cells) };
}

export function inBounds(p: Piece, x: number, y: number, z: number): boolean {
  return x >= 0 && y >= 0 && z >= 0 && x < p.nx && y < p.ny && z < p.nz;
}

const index = (p: Piece, x: number, y: number, z: number) => x + p.nx * (y + p.ny * z);

export function getCell(p: Piece, x: number, y: number, z: number): ShapeId {
  return inBounds(p, x, y, z) ? (p.cells[index(p, x, y, z)] as ShapeId) : Shape.Empty;
}

/** Mutates the piece. Throws if out of bounds. */
export function setCell(p: Piece, x: number, y: number, z: number, s: ShapeId): void {
  if (!inBounds(p, x, y, z)) throw new RangeError(`Cell out of bounds: ${x},${y},${z}`);
  p.cells[index(p, x, y, z)] = s;
}

/** Convenience builder: piece of the given size with the listed cells filled. */
export function pieceFrom(size: Cell, filled: ReadonlyArray<readonly [number, number, number, SolidShapeId?]>): Piece {
  const p = createPiece(size[0], size[1], size[2]);
  for (const [x, y, z, s] of filled) setCell(p, x, y, z, s ?? Shape.Cube);
  return p;
}

export function forEachFilled(p: Piece, fn: (x: number, y: number, z: number, s: SolidShapeId) => void): void {
  for (let z = 0; z < p.nz; z++)
    for (let y = 0; y < p.ny; y++)
      for (let x = 0; x < p.nx; x++) {
        const s = p.cells[index(p, x, y, z)];
        if (s !== Shape.Empty) fn(x, y, z, s as SolidShapeId);
      }
}

export function countFilled(p: Piece): number {
  let n = 0;
  for (const s of p.cells) if (s !== Shape.Empty) n++;
  return n;
}

/** Copy of the piece trimmed to the bounding box of its filled cells (unchanged copy if empty). */
export function cropToContent(p: Piece): Piece {
  const min = [Infinity, Infinity, Infinity];
  const max = [-1, -1, -1];
  forEachFilled(p, (...c) => {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], c[i]);
      max[i] = Math.max(max[i], c[i]);
    }
  });
  if (max[0] < 0) return clonePiece(p);
  const out = createPiece(max[0] - min[0] + 1, max[1] - min[1] + 1, max[2] - min[2] + 1);
  forEachFilled(p, (x, y, z, s) => setCell(out, x - min[0], y - min[1], z - min[2], s));
  return out;
}

const NEIGHBOURS: ReadonlyArray<readonly [AxisDir, AxisDir, number, number, number]> = [
  ['x+', 'x-', 1, 0, 0],
  ['x-', 'x+', -1, 0, 0],
  ['y+', 'y-', 0, 1, 0],
  ['y-', 'y+', 0, -1, 0],
  ['z+', 'z-', 0, 0, 1],
  ['z-', 'z+', 0, 0, -1],
];

/**
 * Two neighbouring cells touch through a surface (not just an edge) when both
 * have a face of positive area on their shared boundary. With the current
 * shapes every partial boundary face contains the bottom edge, so any two
 * partial faces overlap; revisit if shapes with other partial faces are added.
 */
export function cellsTouch(a: SolidShapeId, b: SolidShapeId, dirFromA: AxisDir): boolean {
  const opposite = NEIGHBOURS.find((n) => n[0] === dirFromA)![1];
  return getShape(a).boundaryArea[dirFromA] > 0 && getShape(b).boundaryArea[opposite] > 0;
}

/** True if all filled cells form a single face-connected solid (an empty piece is not connected). */
export function isConnected(p: Piece): boolean {
  const total = countFilled(p);
  if (total === 0) return false;
  let start = -1;
  for (let i = 0; i < p.cells.length; i++) if (p.cells[i] !== Shape.Empty) { start = i; break; }
  const seen = new Uint8Array(p.cells.length);
  const stack = [start];
  seen[start] = 1;
  let visited = 0;
  while (stack.length) {
    const i = stack.pop()!;
    visited++;
    const x = i % p.nx;
    const y = Math.floor(i / p.nx) % p.ny;
    const z = Math.floor(i / (p.nx * p.ny));
    const s = p.cells[i] as SolidShapeId;
    for (const [dir, , dx, dy, dz] of NEIGHBOURS) {
      const nxp = x + dx, nyp = y + dy, nzp = z + dz;
      if (!inBounds(p, nxp, nyp, nzp)) continue;
      const j = index(p, nxp, nyp, nzp);
      const t = p.cells[j];
      if (seen[j] || t === Shape.Empty) continue;
      if (!cellsTouch(s, t as SolidShapeId, dir)) continue;
      seen[j] = 1;
      stack.push(j);
    }
  }
  return visited === total;
}

export type PieceProblem =
  | { kind: 'invalid-shape'; cell: Cell }
  | { kind: 'on-top-of-wedge'; cell: Cell };

/** Structural problems of a piece (unknown shape ids, things stacked on wedges). */
export function validatePiece(p: Piece): PieceProblem[] {
  const problems: PieceProblem[] = [];
  if (p.cells.length !== p.nx * p.ny * p.nz) throw new RangeError('Cell array size mismatch');
  for (let z = 0; z < p.nz; z++)
    for (let y = 0; y < p.ny; y++)
      for (let x = 0; x < p.nx; x++) {
        const s = p.cells[index(p, x, y, z)];
        if (s === Shape.Empty) continue;
        if (!isSolidShape(s)) {
          problems.push({ kind: 'invalid-shape', cell: [x, y, z] });
          continue;
        }
        const below = getCell(p, x, y, z - 1);
        if (below !== Shape.Empty && isSolidShape(below) && getShape(below).isWedge) {
          problems.push({ kind: 'on-top-of-wedge', cell: [x, y, z] });
        }
      }
  return problems;
}

/** True if the point lies strictly inside the solid. Points on cell boundaries are not expected. */
export function occupiedAt(p: Piece, pt: Vec3): boolean {
  const x = Math.floor(pt[0]), y = Math.floor(pt[1]), z = Math.floor(pt[2]);
  const s = getCell(p, x, y, z);
  if (s === Shape.Empty || !isSolidShape(s)) return false;
  return shapeContains(getShape(s), [pt[0] - x, pt[1] - y, pt[2] - z]);
}

export interface PieceHit {
  t: number;
  point: Vec3;
  normal: Vec3;
  /** Signed distance of the hit plane from the origin (normal · point): identifies the plane. */
  planeOffset: number;
  cell: Cell;
}

/**
 * Casts an axis-aligned ray (dir has exactly one non-zero component, ±1)
 * through the piece and returns the first surface hit.
 */
export function castAxisRay(p: Piece, origin: Vec3, dir: Vec3): PieceHit | null {
  const axis = dir.findIndex((v) => v !== 0);
  if (axis < 0 || dir.filter((v) => v !== 0).length !== 1) throw new Error('Ray direction must be axis-aligned');
  const sizes = [p.nx, p.ny, p.nz];
  const fixed = [Math.floor(origin[0]), Math.floor(origin[1]), Math.floor(origin[2])];
  for (let a = 0; a < 3; a++) if (a !== axis && (fixed[a] < 0 || fixed[a] >= sizes[a])) return null;
  const step = dir[axis] > 0 ? 1 : -1;
  const n = sizes[axis];
  for (let k = 0; k < n; k++) {
    const i = step > 0 ? k : n - 1 - k;
    const c = [...fixed];
    c[axis] = i;
    const s = getCell(p, c[0], c[1], c[2]);
    if (s === Shape.Empty || !isSolidShape(s)) continue;
    const local: Vec3 = [origin[0] - c[0], origin[1] - c[1], origin[2] - c[2]];
    const hit = intersectShape(getShape(s), local, dir);
    if (!hit || hit.t < 0) continue;
    const point: Vec3 = [origin[0] + dir[0] * hit.t, origin[1] + dir[1] * hit.t, origin[2] + dir[2] * hit.t];
    return { t: hit.t, point, normal: hit.normal, planeOffset: dot(hit.normal, point), cell: [c[0], c[1], c[2]] };
  }
  return null;
}

/**
 * Casts a ray in any direction through the piece and returns the first
 * surface hit. Brute force over the filled cells (at most 216): fine for the
 * few thousand rays of an isometric view.
 */
export function castRay(p: Piece, origin: Vec3, dir: Vec3): PieceHit | null {
  let best: PieceHit | null = null;
  forEachFilled(p, (x, y, z, s) => {
    const hit = intersectShape(getShape(s), [origin[0] - x, origin[1] - y, origin[2] - z], dir);
    if (!hit || hit.t < 0 || (best && hit.t >= best.t)) return;
    const point: Vec3 = [origin[0] + dir[0] * hit.t, origin[1] + dir[1] * hit.t, origin[2] + dir[2] * hit.t];
    best = { t: hit.t, point, normal: hit.normal, planeOffset: dot(hit.normal, point), cell: [x, y, z] };
  });
  return best;
}
