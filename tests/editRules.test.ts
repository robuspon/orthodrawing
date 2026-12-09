import { describe, expect, it } from 'vitest';
import { adjacentCell, faceAcceptsPlacement, placeShape, placementProblem, removeShape, resizePiece } from '../src/core/editRules';
import { History } from '../src/core/history';
import { countFilled, createPiece, getCell, pieceFrom } from '../src/core/piece';
import { Shape } from '../src/core/shapes';

describe('placement rules', () => {
  it('finds the adjacent cell through a face', () => {
    expect(adjacentCell([1, 1, 1], 'z+')).toEqual([1, 1, 2]);
    expect(adjacentCell([1, 1, 1], 'y-')).toEqual([1, 0, 1]);
  });

  it('accepts placement only on complete faces', () => {
    expect(faceAcceptsPlacement(Shape.Cube, 'z+')).toBe(true);
    expect(faceAcceptsPlacement(Shape.WedgeXPos, 'z+')).toBe(false); // inclined face
    expect(faceAcceptsPlacement(Shape.WedgeXPos, 'y-')).toBe(false); // triangle
    expect(faceAcceptsPlacement(Shape.WedgeXPos, 'x+')).toBe(true); // high vertical face
    expect(faceAcceptsPlacement(Shape.WedgeXPos, 'z-')).toBe(true);
  });

  it('reports why a shape cannot be placed', () => {
    const p = pieceFrom([2, 1, 2], [[0, 0, 0], [1, 0, 0, Shape.WedgeXNeg]]);
    expect(placementProblem(p, [2, 0, 0], Shape.Cube)).toBe('out-of-bounds');
    expect(placementProblem(p, [0, 0, 0], Shape.Cube)).toBe('occupied');
    expect(placementProblem(p, [1, 0, 1], Shape.Cube)).toBe('on-wedge');
    expect(placementProblem(p, [0, 0, 1], Shape.WedgeXPos)).toBeNull();
    const q = pieceFrom([1, 1, 2], [[0, 0, 1]]);
    expect(placementProblem(q, [0, 0, 0], Shape.WedgeXPos)).toBe('wedge-under-object');
    expect(placementProblem(q, [0, 0, 0], Shape.Cube)).toBeNull();
  });

  it('places and removes without mutating the original piece', () => {
    const p = createPiece(2, 2, 2);
    const q = placeShape(p, [1, 1, 0], Shape.WedgeYPos)!;
    expect(getCell(q, 1, 1, 0)).toBe(Shape.WedgeYPos);
    expect(countFilled(p)).toBe(0);
    expect(placeShape(q, [1, 1, 0], Shape.Cube)).toBeNull();
    const r = removeShape(q, [1, 1, 0])!;
    expect(countFilled(r)).toBe(0);
    expect(removeShape(r, [1, 1, 0])).toBeNull();
  });

  it('resizes a piece, dropping what does not fit', () => {
    const p = pieceFrom([3, 1, 1], [[0, 0, 0], [2, 0, 0]]);
    const { piece, dropped } = resizePiece(p, 2, 2, 2, createPiece);
    expect(dropped).toBe(1);
    expect(getCell(piece, 0, 0, 0)).toBe(Shape.Cube);
  });
});

describe('history', () => {
  it('undoes and redoes, and a new push clears redo', () => {
    const h = new History(0);
    h.push(1);
    h.push(2);
    expect(h.undo()).toBe(1);
    expect(h.undo()).toBe(0);
    expect(h.undo()).toBeNull();
    expect(h.redo()).toBe(1);
    h.push(5);
    expect(h.canRedo).toBe(false);
    expect(h.current).toBe(5);
  });
});
