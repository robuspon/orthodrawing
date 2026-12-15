import { describe, expect, it } from 'vitest';
import { FINE, type IsoSet, decomposeIso, isoLines, mirrorIso } from '../src/core/iso/isoLattice';
import { computeIsoView, edgeOnRamps } from '../src/core/iso/isoView';
import { type Piece, createPiece, forEachFilled, pieceFrom, setCell } from '../src/core/piece';
import { Shape, type SolidShapeId } from '../src/core/shapes';

type N = [number, number];

/** Fine pieces of a set of lattice lines. */
function lines(...ls: Array<[N, N]>): string[] {
  const out = new Set<string>();
  for (const [a, b] of ls) {
    const k = decomposeIso(a, b);
    if (!k) throw new Error(`Bad test line ${a} -> ${b}`);
    for (const x of k) out.add(x);
  }
  return [...out].sort();
}

const sorted = (s: IsoSet) => [...s].sort();

/** Same piece mirrored across the x axis (x → nx − 1 − x), wedges turned accordingly. */
function mirrorX(p: Piece): Piece {
  const out = createPiece(p.nx, p.ny, p.nz);
  const swap: Partial<Record<SolidShapeId, SolidShapeId>> = { [Shape.WedgeXPos]: Shape.WedgeXNeg, [Shape.WedgeXNeg]: Shape.WedgeXPos };
  forEachFilled(p, (x, y, z, s) => setCell(out, p.nx - 1 - x, y, z, swap[s] ?? s));
  return out;
}

/** Asymmetric pieces with wedges in every orientation. */
const L = pieceFrom([3, 2, 2], [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0], [0, 1, 1], [2, 0, 1, Shape.WedgeXPos]]);
const crown = pieceFrom([4, 2, 2], [
  [0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0], [3, 1, 0],
  [0, 0, 1, Shape.WedgeXNeg], [1, 0, 1, Shape.WedgeXPos], [2, 0, 1, Shape.WedgeYPos], [3, 1, 1, Shape.WedgeYNeg],
]);

describe('isometric view: single shapes', () => {
  it('cube from the front-left: hexagon, three visible inner edges, three hidden ones', () => {
    const v = computeIsoView(pieceFrom([1, 1, 1], [[0, 0, 0]]), 'left');
    // Corners (x,y,z) → (x+z, y+z). The near top corner (0,0,1) and the far
    // bottom one (1,1,0) both fall on (1,1).
    expect(sorted(v.visible)).toEqual(lines(
      [[0, 0], [1, 0]], [[1, 0], [2, 1]], [[2, 1], [2, 2]], [[2, 2], [1, 2]], [[1, 2], [0, 1]], [[0, 1], [0, 0]],
      [[1, 1], [2, 1]], [[1, 1], [1, 2]], [[1, 1], [0, 0]],
    ));
    expect(sorted(v.hidden)).toEqual(lines([[1, 1], [1, 0]], [[1, 1], [0, 1]], [[1, 1], [2, 2]]));
  });

  it('wedge rising towards +x: its ramp and the triangle in front are seen', () => {
    const v = computeIsoView(pieceFrom([1, 1, 1], [[0, 0, 0, Shape.WedgeXPos]]), 'left');
    expect(sorted(v.visible)).toEqual(lines(
      [[0, 0], [1, 0]], [[1, 0], [2, 1]], [[2, 1], [2, 2]], [[2, 2], [0, 1]], [[0, 1], [0, 0]],
      [[0, 0], [2, 1]],
    ));
    expect(sorted(v.hidden)).toEqual(lines([[1, 1], [1, 0]], [[1, 1], [0, 1]], [[1, 1], [2, 2]]));
  });

  it('cube from the front-right: the front face is on the left', () => {
    const left = computeIsoView(pieceFrom([1, 1, 1], [[0, 0, 0]]), 'left');
    const right = computeIsoView(pieceFrom([1, 1, 1], [[0, 0, 0]]), 'right');
    // A cube is symmetric: the right view is the mirror image of the left one.
    expect(sorted(right.visible)).toEqual(sorted(mirrorIso(left.visible)));
    expect(sorted(right.hidden)).toEqual(sorted(mirrorIso(left.hidden)));
  });
});

describe('isometric view: whole pieces', () => {
  it('does not draw the joints between blocks on a flat face', () => {
    const v = computeIsoView(pieceFrom([2, 1, 1], [[0, 0, 0], [1, 0, 0]]), 'left');
    expect(sorted(v.visible)).toEqual(lines(
      [[0, 0], [2, 0]], [[2, 0], [3, 1]], [[3, 1], [3, 2]], [[3, 2], [1, 2]], [[1, 2], [0, 1]], [[0, 1], [0, 0]],
      [[1, 1], [3, 1]], [[1, 1], [1, 2]], [[1, 1], [0, 0]],
    ));
    // The far bottom corner (2,1,0) → (2,1). Its edge towards (0,1,0) lies
    // partly under the visible edge (1,1)-(3,1): there the visible one wins.
    expect(sorted(v.hidden)).toEqual(lines([[2, 1], [2, 0]], [[1, 1], [0, 1]], [[2, 1], [3, 2]]));
  });

  it('hides the parts that are behind', () => {
    // A 3 × 1 × 3 wall with a cube behind it, against its back face.
    const p = pieceFrom([3, 3, 3], [
      [0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 0, 1], [1, 0, 1], [2, 0, 1], [0, 0, 2], [1, 0, 2], [2, 0, 2], [1, 1, 0],
    ]);
    const v = computeIsoView(p, 'left');
    // Top edges of the cube: (1,2,1)-(2,2,1) → (2,3)-(3,3), and the inner corner
    // (1,1,1)-(2,1,1) → (2,2)-(3,2). No edge of the wall falls on them.
    for (const k of lines([[2, 3], [3, 3]], [[2, 2], [3, 2]])) {
      expect(v.hidden.has(k)).toBe(true);
      expect(v.visible.has(k)).toBe(false);
    }
    // The wall's near vertical edge (0,0,0)-(0,0,3) → (0,0)-(3,3) is seen whole.
    for (const k of lines([[0, 0], [3, 3]])) expect(v.visible.has(k)).toBe(true);
  });

  it('splits an edge hidden only in part, at a crossing between lattice nodes', () => {
    // Wedge rising to the back, then one rising to the front: the bottom back
    // edge of the second one, (1,1,0)-(2,1,0) → (1,1)-(2,1), is hidden behind
    // the first ramp up to where that ramp's edge crosses it, at (1.5, 1).
    const p = pieceFrom([2, 2, 1], [[0, 0, 0, Shape.WedgeYPos], [1, 0, 0, Shape.WedgeYNeg]]);
    const v = computeIsoView(p, 'left');
    const visibleOnLine = isoLines(v.visible).filter((l) => l.dir === 'a' && l.from[1] === FINE);
    expect(visibleOnLine).toEqual([{ dir: 'a', from: [1.5 * FINE, FINE], to: [3 * FINE, FINE], length: 1.5 * FINE }]);
    for (const k of lines([[1, 1], [1.5, 1]])) expect(v.hidden.has(k)).toBe(true);
  });

  it('never marks a piece both visible and hidden', () => {
    for (const p of [L, crown]) for (const side of ['left', 'right'] as const) {
      const v = computeIsoView(p, side);
      expect([...v.visible].filter((k) => v.hidden.has(k))).toEqual([]);
      expect(v.visible.size).toBeGreaterThan(0);
    }
  });

  it('right view = mirror of the left view of the mirrored piece', () => {
    for (const p of [L, crown]) {
      const right = computeIsoView(p, 'right');
      const left = computeIsoView(mirrorX(p), 'left');
      expect(sorted(right.visible)).toEqual(sorted(mirrorIso(left.visible)));
      expect(sorted(right.hidden)).toEqual(sorted(mirrorIso(left.hidden)));
    }
  });

  it('is the same wherever the piece sits in the grid (up to translation)', () => {
    const small = computeIsoView(L, 'left');
    const big = createPiece(5, 4, 3);
    forEachFilled(L, (x, y, z, s) => setCell(big, x + 1, y + 2, z, s));
    const moved = computeIsoView(big, 'left');
    // (x+1, y+2, z) → (p+1, q+2): FINE times that in fine units.
    const shift = (s: IsoSet) => [...s].map((k) => {
      const [p, q, d] = k.split(',');
      return `${Number(p) - FINE},${Number(q) - 2 * FINE},${d}`;
    }).sort();
    expect(shift(moved.visible)).toEqual(sorted(small.visible));
    expect(shift(moved.hidden)).toEqual(sorted(small.hidden));
  });
});

describe('ramps seen edge-on', () => {
  const one = (s: SolidShapeId) => pieceFrom([1, 1, 1], [[0, 0, 0, s]]);

  it('from the front-left: ramps going down to the right or to the back', () => {
    expect(edgeOnRamps(one(Shape.WedgeXNeg), 'left')).toBe(1);
    expect(edgeOnRamps(one(Shape.WedgeYNeg), 'left')).toBe(1);
    expect(edgeOnRamps(one(Shape.WedgeXPos), 'left')).toBe(0);
    expect(edgeOnRamps(one(Shape.WedgeYPos), 'left')).toBe(0);
    expect(edgeOnRamps(one(Shape.Cube), 'left')).toBe(0);
  });

  it('from the front-right: ramps going down to the left or to the back', () => {
    expect(edgeOnRamps(one(Shape.WedgeXPos), 'right')).toBe(1);
    expect(edgeOnRamps(one(Shape.WedgeYNeg), 'right')).toBe(1);
    expect(edgeOnRamps(one(Shape.WedgeXNeg), 'right')).toBe(0);
    expect(edgeOnRamps(one(Shape.WedgeYPos), 'right')).toBe(0);
  });

  it('an edge-on ramp shows no 60° line', () => {
    const v = computeIsoView(one(Shape.WedgeXNeg), 'left');
    expect([...v.visible, ...v.hidden].some((k) => k.endsWith(',d') || k.endsWith(',e'))).toBe(false);
    const w = computeIsoView(one(Shape.WedgeXNeg), 'right');
    expect([...w.visible].some((k) => k.endsWith(',d') || k.endsWith(',e'))).toBe(true);
  });
});
