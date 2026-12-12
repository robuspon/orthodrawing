import { describe, expect, it } from 'vitest';
import { countFilled, createPiece, cropToContent, getCell, pieceFrom } from '../src/core/piece';
import { Shape } from '../src/core/shapes';
import { computeViews } from '../src/core/views';
import { normalize } from '../src/core/segments';

describe('cropToContent', () => {
  it('trims the piece to the bounding box of its cells', () => {
    const p = pieceFrom([5, 5, 4], [[1, 2, 0], [2, 2, 0], [1, 3, 1, Shape.WedgeYNeg]]);
    const c = cropToContent(p);
    expect([c.nx, c.ny, c.nz]).toEqual([2, 2, 2]);
    expect(countFilled(c)).toBe(3);
    expect(getCell(c, 0, 0, 0)).toBe(Shape.Cube);
    expect(getCell(c, 1, 0, 0)).toBe(Shape.Cube);
    expect(getCell(c, 0, 1, 1)).toBe(Shape.WedgeYNeg);
  });

  it('keeps the views (up to translation)', () => {
    const p = pieceFrom([4, 4, 4], [[1, 1, 0], [2, 1, 0], [2, 2, 0], [2, 2, 1, Shape.WedgeXPos]]);
    const a = computeViews(p);
    const b = computeViews(cropToContent(p));
    for (const k of ['front', 'top', 'profile'] as const) {
      expect([...normalize(b[k].visible)].sort()).toEqual([...normalize(a[k].visible)].sort());
    }
  });

  it('returns an unchanged copy of an empty piece', () => {
    const c = cropToContent(createPiece(3, 2, 4));
    expect([c.nx, c.ny, c.nz]).toEqual([3, 2, 4]);
  });
});
