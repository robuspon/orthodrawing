import { describe, expect, it } from 'vitest';
import { gradeToPiece, targetViews } from '../src/core/grading/gradeToPiece';
import { createPiece, pieceFrom } from '../src/core/piece';
import { Shape } from '../src/core/shapes';

const block222 = () => {
  const cells: Array<[number, number, number]> = [];
  for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++) cells.push([x, y, z]);
  return cells;
};

describe('grading views to 3D', () => {
  it('accepts the teacher piece itself', () => {
    const teacher = pieceFrom([3, 2, 2], [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0], [0, 1, 1], [2, 0, 1, Shape.WedgeXPos]]);
    expect(gradeToPiece(targetViews(teacher), teacher).allCorrect).toBe(true);
  });

  it('accepts a different piece with the same views', () => {
    // A full 2×2×2 block, and the same block without its back-right-bottom cube:
    // that cube is hidden from the front, from above and from the left.
    const teacher = pieceFrom([2, 2, 2], block222());
    const student = pieceFrom([2, 2, 2], block222().filter(([x, y, z]) => !(x === 1 && y === 1 && z === 0)));
    expect(student.cells).not.toEqual(teacher.cells);
    const g = gradeToPiece(targetViews(teacher), student);
    expect(g.allCorrect).toBe(true);
  });

  it('with hidden edges in the views, also compares them', () => {
    // Without the back-right-bottom cube the front, top and left views gain hidden edges.
    const teacher = pieceFrom([2, 2, 2], block222());
    const student = pieceFrom([2, 2, 2], block222().filter(([x, y, z]) => !(x === 1 && y === 1 && z === 0)));
    const g = gradeToPiece(targetViews(teacher), student, 'left', true);
    expect(g.allCorrect).toBe(false);
    expect(g.views.front.extraHidden.length).toBeGreaterThan(0);
    expect(g.views.front.extra).toEqual([]);
    expect(g.views.front.missing).toEqual([]);
    expect(gradeToPiece(targetViews(teacher), teacher, 'left', true).allCorrect).toBe(true);
    // A piece with hidden edges the student leaves out: they are missing.
    const back = gradeToPiece(targetViews(student), teacher, 'left', true);
    expect(back.views.front.missingHidden.length).toBeGreaterThan(0);
    expect(back.allCorrect).toBe(false);
  });

  it('accepts a different piece with the same views, using wedges', () => {
    // A wedge instead of the hidden back-right-bottom cube.
    const teacher = pieceFrom([2, 2, 2], block222());
    const student = pieceFrom([2, 2, 2], block222().map(([x, y, z]) =>
      x === 1 && y === 1 && z === 0 ? [x, y, z, Shape.WedgeXPos] as [number, number, number, 2] : [x, y, z] as [number, number, number]));
    expect(gradeToPiece(targetViews(teacher), student).allCorrect).toBe(true);
  });

  it('accepts the same piece built elsewhere in the grid', () => {
    const teacher = pieceFrom([4, 4, 4], [[0, 0, 0], [1, 0, 0], [0, 0, 1]]);
    const student = pieceFrom([4, 4, 4], [[2, 3, 1], [3, 3, 1], [2, 3, 2]]);
    expect(gradeToPiece(targetViews(teacher), student).allCorrect).toBe(true);
  });

  it('marks extra and missing lines for a wrong piece', () => {
    const teacher = pieceFrom([2, 1, 2], [[0, 0, 0], [1, 0, 0], [0, 0, 1]]); // L
    const student = pieceFrom([2, 1, 2], [[0, 0, 0], [1, 0, 0]]); // flat bar
    const g = gradeToPiece(targetViews(teacher), student);
    expect(g.allCorrect).toBe(false);
    expect(g.views.front.correct).toBe(false);
    expect(g.views.front.missing.length).toBeGreaterThan(0);
    // From above both are a 2×1 rectangle, but the L shows the step: the bar misses that line.
    expect(g.views.top.missing).toEqual(['1,0,v']);
    expect(g.views.top.extra).toEqual([]);
  });

  it('aligns the student view on the best match so marks stay meaningful', () => {
    const teacher = pieceFrom([3, 1, 1], [[0, 0, 0], [1, 0, 0], [2, 0, 0]]);
    const student = pieceFrom([3, 1, 1], [[1, 0, 0], [2, 0, 0]]); // one cube short on the left
    const g = gradeToPiece(targetViews(teacher), student);
    // Aligned on one end: three lines of the missing square are missing, and the
    // student's end line is extra (instead of everything being marked wrong).
    expect(g.views.front.missing.length).toBe(3);
    expect(g.views.front.extra).toHaveLength(1);
    expect(g.views.front.extra[0]).toMatch(/,0,v$/);
  });

  it('is not correct for an empty piece', () => {
    const teacher = pieceFrom([1, 1, 1], [[0, 0, 0]]);
    const g = gradeToPiece(targetViews(teacher), createPiece(1, 1, 1));
    expect(g.empty).toBe(true);
    expect(g.allCorrect).toBe(false);
  });
});
