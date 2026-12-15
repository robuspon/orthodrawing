/**
 * Ambiguity check for isometric-answer exercises. The student only sees the
 * three views, but the drawing is graded against the teacher's piece. If
 * another piece has the same views and a different perspective, a student
 * who draws that piece is marked wrong. A full search is out of reach, so
 * this looks for the common case: a piece that differs from the teacher's
 * in a single cell (a block added, removed or changed) inside its bounding
 * box (cells outside it would change the views).
 *
 * A block that becomes a ramp seen edge-on from the perspective's side is
 * not tried: the views show it as a plain square, so no student imagines
 * it, and in the perspective it only removes lines.
 */
import { type Cell, type Piece, clonePiece, cropToContent, getCell, isConnected, setCell, validatePiece } from '../piece';
import { type SegSet, bbox, setsEqual, translate } from '../segments';
import { Shape, type ShapeId } from '../shapes';
import { type Edge3, type ProfileSide, type Projection, candidateSegments, computeView, featureEdges, isVisibleEdge, viewFrame } from '../views';
import { type IsoSet, isoBBox, translateIso } from './isoLattice';
import { computeIsoView, isEdgeOnRamp } from './isoView';

/**
 * A cell with cubes on all six sides: changing it only makes a hollow inside
 * the piece, which no student would draw, so it is not tried.
 */
function enclosed(p: Piece, x: number, y: number, z: number): boolean {
  const n: [number, number, number][] = [[x + 1, y, z], [x - 1, y, z], [x, y + 1, z], [x, y - 1, z], [x, y, z + 1], [x, y, z - 1]];
  return n.every(([a, b, c]) => getCell(p, a, b, c) === Shape.Cube);
}

const ALL_SHAPES: readonly ShapeId[] = [Shape.Empty, Shape.Cube, Shape.WedgeXPos, Shape.WedgeXNeg, Shape.WedgeYPos, Shape.WedgeYNeg];

/**
 * What the student sees of one view, moved so the visible edges start at the
 * origin: the visible edges, plus the hidden ones (marked "h:") when the
 * exercise shows them. `edges` is computed lazily: only hidden edges need it.
 */
function shownView(p: Piece, kind: Projection, edges: (() => Edge3[]) | null): Set<string> {
  let visible: SegSet;
  let hidden: SegSet = new Set();
  if (edges) {
    const v = computeView(p, kind, edges());
    visible = v.visible;
    hidden = v.hidden;
  } else {
    const { width, height } = viewFrame(p, kind);
    visible = new Set();
    for (const k of candidateSegments(width, height)) if (isVisibleEdge(p, kind, k)) visible.add(k);
  }
  const b = bbox(visible);
  if (!b) return new Set(visible);
  const out = new Set<string>(translate(visible, -b.minX, -b.minY));
  for (const k of translate(hidden, -b.minX, -b.minY)) out.add(`h:${k}`);
  return out;
}

/** The perspective's lines, moved so that the visible ones start at the origin. */
function isoShape(p: Piece, isoSide: ProfileSide, withHidden: boolean): { visible: IsoSet; hidden: IsoSet } {
  const view = computeIsoView(p, isoSide, featureEdges(p));
  const b = isoBBox(view.visible);
  if (!b) return { visible: new Set(), hidden: new Set() };
  return {
    visible: translateIso(view.visible, -b.minP, -b.minQ),
    hidden: withHidden ? translateIso(view.hidden, -b.minP, -b.minQ) : new Set(),
  };
}

export interface Ambiguity {
  /** The teacher's piece cropped to its content: `alternative` uses the same grid. */
  base: Piece;
  alternative: Piece;
  /** The cell that differs, and its shape in each piece (Empty when there is no block). */
  cell: Cell;
  from: ShapeId;
  to: ShapeId;
}

/**
 * Another piece with the same visible front, top and profile views (profile
 * on `side`) whose perspective from `isoSide` differs in what is graded
 * (visible lines, and hidden ones when `gradeHidden`); or null if none of
 * the single-cell changes gives one. With `viewsHidden` the views shown
 * include hidden edges, so those must match too.
 */
export function findAmbiguousPiece(p: Piece, side: ProfileSide, isoSide: ProfileSide, gradeHidden: boolean, viewsHidden = false): Ambiguity | null {
  const base = cropToContent(p);
  if (base.cells.every((c) => c === Shape.Empty)) return null;
  const projections: Projection[] = ['front', 'top', side];
  const lazyEdges = (q: Piece) => {
    let e: Edge3[] | undefined;
    return viewsHidden ? () => (e ??= featureEdges(q)) : null;
  };
  const baseEdges = lazyEdges(base);
  const views = projections.map((k) => shownView(base, k, baseEdges));
  const iso = isoShape(base, isoSide, gradeHidden);
  for (let z = 0; z < base.nz; z++)
    for (let y = 0; y < base.ny; y++)
      for (let x = 0; x < base.nx; x++) {
        const current = getCell(base, x, y, z);
        if (enclosed(base, x, y, z)) continue;
        for (const s of ALL_SHAPES) {
          if (s === current || (s !== Shape.Empty && isEdgeOnRamp(s, isoSide))) continue;
          const q = clonePiece(base);
          setCell(q, x, y, z, s);
          if (q.cells.every((c) => c === Shape.Empty) || validatePiece(q).length > 0 || !isConnected(q)) continue;
          // Stops at the first view that differs, which is usually the first one.
          const qEdges = lazyEdges(q);
          if (!projections.every((k, i) => setsEqual(shownView(q, k, qEdges), views[i]))) continue;
          const qIso = isoShape(q, isoSide, gradeHidden);
          if (!setsEqual(qIso.visible, iso.visible) || !setsEqual(qIso.hidden, iso.hidden)) return { base, alternative: q, cell: [x, y, z], from: current, to: s };
        }
      }
  return null;
}
