import { describe, expect, it } from 'vitest';
import { Shape, type SolidShapeId } from '../src/core/shapes';
import { pieceFrom } from '../src/core/piece';
import { computeViews, featureEdges } from '../src/core/views';
import { poly, rect, segs, sorted } from './helpers';

/** Front/top/left visible edges and hidden edges, as sorted key arrays. */
function views(size: [number, number, number], cells: Array<[number, number, number, SolidShapeId?]>) {
  const v = computeViews(pieceFrom(size, cells));
  return {
    front: sorted(v.front.visible),
    top: sorted(v.top.visible),
    left: sorted(v.profile.visible),
    hiddenFront: sorted(v.front.hidden),
    hiddenTop: sorted(v.top.hidden),
    hiddenLeft: sorted(v.profile.hidden),
  };
}

describe('views: cubes', () => {
  it('a single cube gives three unit squares', () => {
    const v = views([1, 1, 1], [[0, 0, 0]]);
    const square = segs(rect(0, 0, 1, 1));
    expect(v.front).toEqual(square);
    expect(v.top).toEqual(square);
    expect(v.left).toEqual(square);
    expect(v.hiddenFront).toEqual([]);
    expect(v.hiddenTop).toEqual([]);
    expect(v.hiddenLeft).toEqual([]);
  });

  it('a single cube inside a larger grid is placed by its position', () => {
    const v = views([3, 3, 3], [[2, 1, 0]]);
    expect(v.front).toEqual(segs(rect(2, 0, 3, 1)));
    expect(v.top).toEqual(segs(rect(2, 1, 3, 2)));
    // Left profile: u = ny - y, so y=1 maps to u in [1,2].
    expect(v.left).toEqual(segs(rect(1, 0, 2, 1)));
  });

  it('two adjacent cubes have no interior line', () => {
    const v = views([2, 1, 1], [[0, 0, 0], [1, 0, 0]]);
    expect(v.front).toEqual(segs(rect(0, 0, 2, 1)));
    expect(v.top).toEqual(segs(rect(0, 0, 2, 1)));
    expect(v.left).toEqual(segs(rect(0, 0, 1, 1)));
    expect(v.hiddenFront).toEqual([]);
  });

  it('two cubes one behind the other', () => {
    const v = views([1, 2, 1], [[0, 0, 0], [0, 1, 0]]);
    expect(v.front).toEqual(segs(rect(0, 0, 1, 1)));
    expect(v.top).toEqual(segs(rect(0, 0, 1, 2)));
    expect(v.left).toEqual(segs(rect(0, 0, 2, 1)));
  });

  it('an L piece', () => {
    const v = views([2, 1, 2], [[0, 0, 0], [1, 0, 0], [0, 0, 1]]);
    expect(v.front).toEqual(segs(poly([0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2], [0, 0])));
    // From above, the top of the column is higher than the top of the right cube.
    expect(v.top).toEqual(segs(rect(0, 0, 2, 1), poly([1, 0], [1, 1])));
    expect(v.left).toEqual(segs(rect(0, 0, 1, 2)));
    // The inner corner and the top of the right cube hide behind the left face.
    expect(v.hiddenLeft).toEqual(segs(poly([0, 1], [1, 1])));
    expect(v.hiddenFront).toEqual([]);
    expect(v.hiddenTop).toEqual([]);
  });

  it('a stepped piece', () => {
    const v = views([3, 1, 3], [[0, 0, 0], [1, 0, 0], [2, 0, 0], [1, 0, 1], [2, 0, 1], [2, 0, 2]]);
    expect(v.front).toEqual(segs(poly([0, 0], [3, 0], [3, 3], [2, 3], [2, 2], [1, 2], [1, 1], [0, 1], [0, 0])));
    expect(v.top).toEqual(segs(rect(0, 0, 3, 1), poly([1, 0], [1, 1]), poly([2, 0], [2, 1])));
    // Seen from the left each step is a face at a different depth: the lines are visible.
    expect(v.left).toEqual(segs(rect(0, 0, 1, 3), poly([0, 1], [1, 1]), poly([0, 2], [1, 2])));
    expect(v.hiddenLeft).toEqual([]);
    expect(v.hiddenFront).toEqual([]);
  });

  it('a stepped piece in depth shows the steps from the left', () => {
    // Steps rising towards the back.
    const v = views([1, 2, 2], [[0, 0, 0], [0, 1, 0], [0, 1, 1]]);
    expect(v.front).toEqual(segs(rect(0, 0, 1, 2), poly([0, 1], [1, 1])));
    // Left profile: front (y=0) is on the right.
    expect(v.left).toEqual(segs(poly([0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2], [0, 0])));
    expect(v.top).toEqual(segs(rect(0, 0, 1, 2), poly([0, 1], [1, 1])));
  });
});

describe('views: wedges on top of a cube (1×1×2)', () => {
  const tower = (w: SolidShapeId) => views([1, 1, 2], [[0, 0, 0], [0, 0, 1, w]]);
  const square = segs(rect(0, 0, 1, 1));

  it('ramp rising to +x: diagonal in the front view, horizontal line in the left view', () => {
    const v = tower(Shape.WedgeXPos);
    expect(v.front).toEqual(segs(poly([0, 0], [1, 0], [1, 2], [0, 1], [0, 0])));
    expect(v.top).toEqual(square);
    expect(v.left).toEqual(segs(rect(0, 0, 1, 2), poly([0, 1], [1, 1])));
    expect(v.hiddenLeft).toEqual([]);
  });

  it('ramp rising to -x: diagonal in the front view, hidden line in the left view', () => {
    const v = tower(Shape.WedgeXNeg);
    expect(v.front).toEqual(segs(poly([0, 0], [1, 0], [1, 1], [0, 2], [0, 0])));
    expect(v.top).toEqual(square);
    expect(v.left).toEqual(segs(rect(0, 0, 1, 2)));
    expect(v.hiddenLeft).toEqual(segs(poly([0, 1], [1, 1])));
  });

  it('ramp rising to +y: horizontal line in the front view, diagonal in the left view', () => {
    const v = tower(Shape.WedgeYPos);
    expect(v.front).toEqual(segs(rect(0, 0, 1, 2), poly([0, 1], [1, 1])));
    expect(v.top).toEqual(square);
    // Back (y=1) is on the left of the profile, so the high side is on the left.
    expect(v.left).toEqual(segs(poly([0, 0], [1, 0], [1, 1], [0, 2], [0, 0])));
    expect(v.hiddenFront).toEqual([]);
  });

  it('ramp rising to -y: no line in the front view (hidden), diagonal in the left view', () => {
    const v = tower(Shape.WedgeYNeg);
    expect(v.front).toEqual(segs(rect(0, 0, 1, 2)));
    expect(v.hiddenFront).toEqual(segs(poly([0, 1], [1, 1])));
    expect(v.top).toEqual(square);
    expect(v.left).toEqual(segs(poly([0, 0], [1, 0], [1, 2], [0, 1], [0, 0])));
  });

  it('a lone wedge shows a triangle in one view and squares in the other two', () => {
    const v = views([1, 1, 1], [[0, 0, 0, Shape.WedgeXPos]]);
    expect(v.front).toEqual(segs(poly([0, 0], [1, 0], [1, 1], [0, 0])));
    expect(v.top).toEqual(square);
    expect(v.left).toEqual(square);
  });
});

describe('views: wedge next to a cube', () => {
  it('ramp going down from the cube: no line between cube and wedge in front', () => {
    const v = views([2, 1, 1], [[0, 0, 0], [1, 0, 0, Shape.WedgeXNeg]]);
    expect(v.front).toEqual(segs(poly([0, 0], [2, 0], [1, 1], [0, 1], [0, 0])));
    // From above the flat top and the ramp are different faces.
    expect(v.top).toEqual(segs(rect(0, 0, 2, 1), poly([1, 0], [1, 1])));
    expect(v.left).toEqual(segs(rect(0, 0, 1, 1)));
    expect(v.hiddenLeft).toEqual([]);
  });

  it('ramp rising away from the cube: valley between them', () => {
    const v = views([2, 1, 1], [[0, 0, 0], [1, 0, 0, Shape.WedgeXPos]]);
    expect(v.front).toEqual(segs(rect(0, 0, 1, 1), poly([1, 0], [2, 0], [2, 1], [1, 0])));
    expect(v.top).toEqual(segs(rect(0, 0, 2, 1), poly([1, 0], [1, 1])));
    expect(v.left).toEqual(segs(rect(0, 0, 1, 1)));
  });
});

describe('views: holes', () => {
  it('a hole through the piece is only visible from the front', () => {
    const cells: Array<[number, number, number]> = [];
    for (let x = 0; x < 3; x++) for (let z = 0; z < 3; z++) if (!(x === 1 && z === 1)) cells.push([x, 0, z]);
    const v = views([3, 1, 3], cells);
    expect(v.front).toEqual(segs(rect(0, 0, 3, 3), rect(1, 1, 2, 2)));
    expect(v.top).toEqual(segs(rect(0, 0, 3, 1)));
    expect(v.left).toEqual(segs(rect(0, 0, 1, 3)));
    expect(v.hiddenTop).toEqual(segs(poly([1, 0], [1, 1]), poly([2, 0], [2, 1])));
    expect(v.hiddenLeft).toEqual(segs(poly([0, 1], [1, 1]), poly([0, 2], [1, 2])));
  });

  it('a blind notch at the back is hidden from the front and visible from above', () => {
    // 2×2×1 block with the back-right cell missing.
    const v = views([2, 2, 1], [[0, 0, 0], [1, 0, 0], [0, 1, 0]]);
    expect(v.front).toEqual(segs(rect(0, 0, 2, 1)));
    expect(v.top).toEqual(segs(poly([0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2], [0, 0])));
    expect(v.left).toEqual(segs(rect(0, 0, 2, 1)));
    expect(v.hiddenFront).toEqual(segs(poly([1, 0], [1, 1])));
  });
});

describe('views: invariants', () => {
  it('every visible edge is the projection of a 3D feature edge', async () => {
    const { projectedEdges } = await import('../src/core/views');
    const p = pieceFrom([3, 2, 2], [
      [0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0], [1, 1, 0],
      [0, 1, 1, Shape.WedgeYNeg], [2, 0, 1, Shape.WedgeXNeg], [1, 0, 1],
    ]);
    const edges = featureEdges(p);
    const v = computeViews(p);
    for (const k of ['front', 'top', 'profile'] as const) {
      const proj = projectedEdges(p, v[k].projection, edges);
      for (const s of v[k].visible) expect(proj.has(s), `${k} ${s}`).toBe(true);
    }
  });
});
