import { describe, expect, it } from 'vitest';
import { SHAPES, Shape, getShape, intersectShape, rotateWedge, shapeContains } from '../src/core/shapes';
import { cellsTouch, createPiece, isConnected, pieceFrom, validatePiece } from '../src/core/piece';

describe('shape catalogue', () => {
  it('builds a cube with 6 square faces and 8 vertices', () => {
    const cube = getShape(Shape.Cube);
    expect(cube.faces).toHaveLength(6);
    expect(cube.vertices).toHaveLength(8);
    for (const f of cube.faces) expect(f.area).toBeCloseTo(1);
  });

  it('builds wedges as triangular prisms with a 45° face', () => {
    for (const id of [Shape.WedgeXPos, Shape.WedgeXNeg, Shape.WedgeYPos, Shape.WedgeYNeg] as const) {
      const w = getShape(id);
      expect(w.faces).toHaveLength(5);
      expect(w.vertices).toHaveLength(6);
      const inclined = w.faces.find((f) => Math.abs(f.plane.n[2]) > 0.1 && Math.abs(f.plane.n[2]) < 0.9)!;
      expect(inclined.area).toBeCloseTo(Math.SQRT2);
      expect(w.boundaryArea['z-']).toBe(1);
      expect(w.boundaryArea['z+']).toBe(0);
    }
  });

  it('has the high vertical face on the side the ramp rises to', () => {
    expect(SHAPES[Shape.WedgeXPos].boundaryArea).toMatchObject({ 'x+': 1, 'x-': 0, 'y+': 0.5, 'y-': 0.5 });
    expect(SHAPES[Shape.WedgeXNeg].boundaryArea).toMatchObject({ 'x+': 0, 'x-': 1 });
    expect(SHAPES[Shape.WedgeYPos].boundaryArea).toMatchObject({ 'y+': 1, 'y-': 0, 'x+': 0.5 });
    expect(SHAPES[Shape.WedgeYNeg].boundaryArea).toMatchObject({ 'y+': 0, 'y-': 1 });
  });

  it('contains and intersects points consistently', () => {
    const w = getShape(Shape.WedgeXPos);
    expect(shapeContains(w, [0.8, 0.5, 0.2])).toBe(true);
    expect(shapeContains(w, [0.2, 0.5, 0.8])).toBe(false);
    const hit = intersectShape(w, [0.37, -1, 0.2], [0, 1, 0])!;
    expect(hit.t).toBeCloseTo(1);
    expect(hit.normal).toEqual([0, -1, 0]);
    expect(intersectShape(w, [0.2, -1, 0.5], [0, 1, 0])).toBeNull();
  });

  it('rotates wedges through the four orientations', () => {
    let id: 1 | 2 | 3 | 4 | 5 = Shape.WedgeXPos;
    const seen = new Set<number>();
    for (let i = 0; i < 4; i++) { seen.add(id); id = rotateWedge(id); }
    expect(seen.size).toBe(4);
    expect(id).toBe(Shape.WedgeXPos);
  });
});

describe('piece', () => {
  it('rejects invalid sizes', () => {
    expect(() => createPiece(0, 4, 4)).toThrow();
    expect(() => createPiece(7, 4, 4)).toThrow();
  });

  it('detects anything stacked on a wedge', () => {
    const p = pieceFrom([1, 1, 2], [[0, 0, 0, Shape.WedgeXPos], [0, 0, 1]]);
    expect(validatePiece(p)).toEqual([{ kind: 'on-top-of-wedge', cell: [0, 0, 1] }]);
    expect(validatePiece(pieceFrom([1, 1, 2], [[0, 0, 0], [0, 0, 1, Shape.WedgeXPos]]))).toEqual([]);
  });

  it('checks face connectivity', () => {
    expect(isConnected(pieceFrom([2, 1, 1], [[0, 0, 0], [1, 0, 0]]))).toBe(true);
    expect(isConnected(pieceFrom([3, 1, 1], [[0, 0, 0], [2, 0, 0]]))).toBe(false);
    // Diagonal neighbours share only an edge.
    expect(isConnected(pieceFrom([2, 2, 1], [[0, 0, 0], [1, 1, 0]]))).toBe(false);
    // The low edge of a wedge touches the cube only along a line.
    expect(cellsTouch(Shape.Cube, Shape.WedgeXPos, 'x+')).toBe(false);
    expect(cellsTouch(Shape.Cube, Shape.WedgeXNeg, 'x+')).toBe(true);
    expect(cellsTouch(Shape.WedgeXNeg, Shape.Cube, 'x-')).toBe(true);
    expect(isConnected(pieceFrom([2, 1, 1], [[0, 0, 0], [1, 0, 0, Shape.WedgeXPos]]))).toBe(false);
    expect(isConnected(pieceFrom([2, 1, 1], [[0, 0, 0], [1, 0, 0, Shape.WedgeXNeg]]))).toBe(true);
    expect(isConnected(createPiece(2, 2, 2))).toBe(false);
  });
});
