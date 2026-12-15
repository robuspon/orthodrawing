import { describe, expect, it } from 'vitest';
import {
  addStroke, clearDrawing, createDrawing, drawingSegments, drawnLines, nearestSegment, removeStrokeAt, sheetSizeFor, snapToNode, type Drawing,
} from '../src/core/drawing';
import { sorted } from './helpers';

function draw(d: Drawing, ...pts: Array<[number, number]>): Drawing {
  for (let i = 0; i + 1 < pts.length; i++) {
    const r = addStroke(d, pts[i], pts[i + 1]);
    if (!r.ok) throw new Error(r.problem);
    d = r.drawing;
  }
  return d;
}

const ROOMY = 2;

describe('drawing sheet', () => {
  it('sizes the sheet with room for the three views', () => {
    expect(sheetSizeFor({ nx: 4, ny: 3, nz: 2 })).toEqual({ width: 14, height: 11 });
    // Level 1 ("Escalón", 3 × 2 × 2): small pieces get the minimum sheet.
    expect(sheetSizeFor({ nx: 3, ny: 2, nz: 2 })).toEqual({ width: 12, height: 10 });
    expect(sheetSizeFor({ nx: 6, ny: 6, nz: 6 })).toEqual({ width: 21, height: 21 });
  });

  it('leaves room for the views two units apart, starting anywhere in the first third', () => {
    for (let nx = 1; nx <= 6; nx++)
      for (let ny = 1; ny <= 6; ny++)
        for (let nz = 1; nz <= 6; nz++) {
          const { width, height } = sheetSizeFor({ nx, ny, nz });
          expect(Math.floor(width / 3) + nx + ROOMY + ny, `${nx}×${ny}×${nz} width`).toBeLessThanOrEqual(width);
          expect(Math.floor(height / 3) + nz + ROOMY + ny, `${nx}×${ny}×${nz} height`).toBeLessThanOrEqual(height);
        }
  });

  it('snaps to the nearest node inside the sheet', () => {
    const d = createDrawing(5, 5);
    expect(snapToNode(d, 1.4, 2.6)).toEqual([1, 3]);
    expect(snapToNode(d, -2, 9)).toEqual([0, 5]);
  });

  it('decomposes strokes into unit segments and merges overlaps', () => {
    const d = draw(createDrawing(10, 10), [0, 0], [3, 0], [3, 3]);
    const d2 = draw(d, [1, 0], [5, 0]);
    expect(drawingSegments(d2).size).toBe(8);
    expect(sorted(drawingSegments(d2)).filter((k) => k.endsWith('h'))).toEqual(['0,0,h', '1,0,h', '2,0,h', '3,0,h', '4,0,h']);
  });

  it('accepts 45° strokes and rejects other directions, zero length and outside points', () => {
    const d = createDrawing(5, 5);
    expect(addStroke(d, [0, 0], [2, 2]).ok).toBe(true);
    expect(addStroke(d, [0, 0], [2, 1])).toEqual({ ok: false, problem: 'invalid-direction' });
    expect(addStroke(d, [1, 1], [1, 1])).toEqual({ ok: false, problem: 'zero-length' });
    expect(addStroke(d, [0, 0], [6, 0])).toEqual({ ok: false, problem: 'outside' });
  });

  it('ignores strokes that add nothing new', () => {
    const d = draw(createDrawing(5, 5), [0, 0], [3, 0]);
    const r = addStroke(d, [2, 0], [1, 0]);
    expect(r.ok && r.changed).toBe(false);
    expect(r.ok && r.drawing).toBe(d);
  });

  it('removes the most recent stroke under a segment, keeping what other strokes cover', () => {
    let d = draw(createDrawing(10, 10), [0, 0], [4, 0]);
    d = draw(d, [2, 0], [2, 2]);
    d = draw(d, [3, 0], [6, 0]);
    // 3,0,h is covered by the first and the third stroke: the third goes away.
    d = removeStrokeAt(d, '3,0,h')!;
    expect(sorted(drawingSegments(d))).toEqual(['0,0,h', '1,0,h', '2,0,h', '2,0,v', '2,1,v', '3,0,h']);
    expect(removeStrokeAt(d, '9,9,h')).toBeNull();
    expect(drawingSegments(clearDrawing(d)).size).toBe(0);
  });

  it('keeps solid and dashed lines apart; the latest stroke sets the type', () => {
    let d = draw(createDrawing(6, 6), [0, 0], [3, 0]);
    let r = addStroke(d, [1, 0], [2, 0], true);
    expect(r.ok && r.changed).toBe(true);
    if (!r.ok) return;
    d = r.drawing;
    expect(sorted(drawnLines(d).solid)).toEqual(['0,0,h', '2,0,h']);
    expect(sorted(drawnLines(d).dashed)).toEqual(['1,0,h']);
    // Same line, same type again: nothing changes.
    r = addStroke(d, [1, 0], [2, 0], true);
    expect(r.ok && r.changed).toBe(false);
    // Deleting the dashed stroke brings back the solid line below it.
    d = removeStrokeAt(d, '1,0,h')!;
    expect(sorted(drawnLines(d).solid)).toEqual(['0,0,h', '1,0,h', '2,0,h']);
    expect(drawnLines(d).dashed.size).toBe(0);
  });

  it('finds the segment under the pointer', () => {
    const segs = ['0,0,h', '0,0,v', '1,1,p'];
    expect(nearestSegment(segs, [0.5, 0.1], 0.25)).toBe('0,0,h');
    expect(nearestSegment(segs, [0.1, 0.6], 0.25)).toBe('0,0,v');
    expect(nearestSegment(segs, [1.5, 1.45], 0.25)).toBe('1,1,p');
    expect(nearestSegment(segs, [3, 3], 0.25)).toBeNull();
  });
});
