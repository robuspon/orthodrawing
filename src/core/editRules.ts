/** Placement and removal rules of the 3D editor (pure, no Three.js). */
import { type Cell, type Piece, clonePiece, getCell, inBounds, setCell } from './piece';
import { type AxisDir, type SolidShapeId, Shape, getShape, isSolidShape } from './shapes';

export type PlacementProblem = 'out-of-bounds' | 'occupied' | 'on-wedge' | 'wedge-under-object';

const OFFSETS: Record<AxisDir, Cell> = {
  'x+': [1, 0, 0],
  'x-': [-1, 0, 0],
  'y+': [0, 1, 0],
  'y-': [0, -1, 0],
  'z+': [0, 0, 1],
  'z-': [0, 0, -1],
};

/** Cell adjacent to the given cell through one of its faces. */
export function adjacentCell(cell: Cell, dir: AxisDir): Cell {
  const o = OFFSETS[dir];
  return [cell[0] + o[0], cell[1] + o[1], cell[2] + o[2]];
}

/** Only complete square faces accept a new piece next to them. */
export function faceAcceptsPlacement(shape: SolidShapeId, dir: AxisDir): boolean {
  return getShape(shape).boundaryArea[dir] >= 1 - 1e-9;
}

/** Why a shape cannot be placed at a cell, or null if it can. */
export function placementProblem(p: Piece, cell: Cell, shape: SolidShapeId): PlacementProblem | null {
  const [x, y, z] = cell;
  if (!inBounds(p, x, y, z)) return 'out-of-bounds';
  if (getCell(p, x, y, z) !== Shape.Empty) return 'occupied';
  const below = getCell(p, x, y, z - 1);
  if (isSolidShape(below) && getShape(below).isWedge) return 'on-wedge';
  if (getShape(shape).isWedge && getCell(p, x, y, z + 1) !== Shape.Empty) return 'wedge-under-object';
  return null;
}

/** Returns a new piece with the shape placed, or null if not allowed. */
export function placeShape(p: Piece, cell: Cell, shape: SolidShapeId): Piece | null {
  if (placementProblem(p, cell, shape)) return null;
  const q = clonePiece(p);
  setCell(q, cell[0], cell[1], cell[2], shape);
  return q;
}

/** Returns a new piece without the given cell, or null if it was empty. */
export function removeShape(p: Piece, cell: Cell): Piece | null {
  const [x, y, z] = cell;
  if (getCell(p, x, y, z) === Shape.Empty) return null;
  const q = clonePiece(p);
  setCell(q, x, y, z, Shape.Empty);
  return q;
}

/**
 * Copies a piece into a grid of another size, keeping cells that fit.
 * Returns the new piece and how many cells were dropped.
 */
export function resizePiece(p: Piece, nx: number, ny: number, nz: number, create: (nx: number, ny: number, nz: number) => Piece): { piece: Piece; dropped: number } {
  const q = create(nx, ny, nz);
  let dropped = 0;
  for (let z = 0; z < p.nz; z++)
    for (let y = 0; y < p.ny; y++)
      for (let x = 0; x < p.nx; x++) {
        const s = getCell(p, x, y, z);
        if (s === Shape.Empty) continue;
        if (inBounds(q, x, y, z)) setCell(q, x, y, z, s);
        else dropped++;
      }
  return { piece: q, dropped };
}
