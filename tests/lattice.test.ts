import { describe, expect, it } from 'vitest';
import {
  addStroke, createDrawing, drawingSegments, drawnLines, isoSheetSizeFor, nearestSegment, removeStrokeAt, snapPoints, snapToNode, type Drawing,
} from '../src/core/drawing';
import { FINE, decomposeIso, isoToScreen } from '../src/core/iso/isoLattice';
import { ISO, SQUARE, isoSheetWidth } from '../src/core/lattice';

type N = [number, number];

function draw(d: Drawing, ...pts: N[]): Drawing {
  for (let i = 0; i + 1 < pts.length; i++) {
    const r = addStroke(d, pts[i], pts[i + 1]);
    if (!r.ok) throw new Error(`${pts[i]} -> ${pts[i + 1]}: ${r.problem}`);
    d = r.drawing;
  }
  return d;
}

const sortNodes = (ns: readonly (readonly number[])[]) => ns.map((n) => n.join(',')).sort();
/** An isometric sheet 8 columns wide and 6 units high. */
const iso = () => createDrawing(isoSheetWidth(8), 6, 'iso');

describe('square lattice', () => {
  it('keeps the drawing format of the views sheet', () => {
    expect(createDrawing(4, 3)).toEqual({ width: 4, height: 3, strokes: [] });
    expect(SQUARE.nodes(2, 1)).toHaveLength(6);
    expect(SQUARE.crossings(['0,0,p', '0,0,n'])).toEqual([]);
  });
});

describe('isometric lattice on a sheet', () => {
  it('lists the nodes inside the sheet, with (0,0) at its bottom-left corner', () => {
    const nodes = ISO.nodes(isoSheetWidth(2), 1);
    // Columns p − q = 0..2 and rows p + q = 0..2, of the same parity.
    for (const n of nodes) {
      const [x, y] = isoToScreen(n[0], n[1]);
      expect(x).toBeGreaterThanOrEqual(-1e-9);
      expect(y).toBeGreaterThanOrEqual(-1e-9);
      expect(x).toBeLessThanOrEqual(isoSheetWidth(2) + 1e-9);
      expect(y).toBeLessThanOrEqual(1 + 1e-9);
    }
    expect(sortNodes(nodes)).toEqual(sortNodes([[0, 0], [1, -1], [1, 0], [1, 1], [2, 0]]));
  });

  it('sizes the sheet with room for the perspective and a margin', () => {
    const s = isoSheetSizeFor({ nx: 3, ny: 2, nz: 4 });
    expect(s.width).toBeCloseTo(isoSheetWidth(6 + 4));
    expect(s.height).toBe(3 + 4 + 4);
    const big = isoSheetSizeFor({ nx: 5, ny: 4, nz: 3 });
    expect(big.width).toBeCloseTo(isoSheetWidth(9 + 4));
    expect(big.height).toBe(5 + 3 + 4);
  });

  it('gives small pieces a minimum sheet', () => {
    const s = isoSheetSizeFor({ nx: 1, ny: 1, nz: 1 });
    expect(s.width).toBeCloseTo(isoSheetWidth(6 + 4));
    expect(s.height).toBe(5 + 4);
  });

  it('snaps to the nearest grid node inside the sheet', () => {
    const d = iso();
    const [x, y] = isoToScreen(2, 1);
    expect(snapToNode(d, x + 0.1, y - 0.1)).toEqual([2, 1]);
    // Outside the sheet: the nearest node on it.
    const n = snapToNode(d, -3, -3);
    expect(ISO.inSheet(d.width, d.height, n)).toBe(true);
    expect(n).toEqual([0, 0]);
  });

  it('draws along the axes and the wedge slopes, never horizontally', () => {
    const d = iso();
    // a, b, c, d and e from (2,1).
    for (const b of [[3, 1], [2, 2], [3, 2], [4, 2], [3, 3]] as N[]) expect(addStroke(d, [2, 1], b).ok).toBe(true);
    // f is a lattice direction, but horizontal on the sheet: not offered.
    expect(addStroke(d, [2, 1], [3, 0])).toEqual({ ok: false, problem: 'invalid-direction' });
    expect(addStroke(d, [2, 1], [5, 2])).toEqual({ ok: false, problem: 'invalid-direction' });
    expect(addStroke(d, [2, 1], [2.3, 1])).toEqual({ ok: false, problem: 'invalid-direction' });
    expect(addStroke(d, [0, 0], [0, 1])).toEqual({ ok: false, problem: 'outside' });
  });

  it('stores strokes as fine pieces and keeps solid and dashed apart', () => {
    let d = draw(iso(), [1, 0], [3, 0]);
    const r = addStroke(d, [2, 0], [3, 0], true);
    if (!r.ok) throw new Error(r.problem);
    d = r.drawing;
    expect(drawingSegments(d).size).toBe(2 * FINE);
    expect([...drawnLines(d).dashed].sort()).toEqual([...decomposeIso([2, 0], [3, 0])!].sort());
    expect(removeStrokeAt(d, [...drawnLines(d).dashed][0])!.strokes).toHaveLength(1);
  });

  it('finds the line under the pointer in sheet units', () => {
    const d = draw(iso(), [1, 0], [3, 1]);
    const segs = drawingSegments(d);
    const [ax, ay] = isoToScreen(1, 0);
    const [bx, by] = isoToScreen(3, 1);
    const k = nearestSegment(segs, [(ax + bx) / 2, (ay + by) / 2 + 0.05], 0.2, ISO);
    expect(k && k.endsWith(',d')).toBe(true);
    expect(nearestSegment(segs, [ax, ay + 2], 0.2, ISO)).toBeNull();
  });

  it('offers the crossing of two drawn lines between grid nodes', () => {
    // b-line (2,0)-(2,2) and d-line (1,0)-(3,1) cross at (2, 0.5).
    const d = draw(draw(iso(), [2, 0], [2, 2]), [1, 0], [3, 1]);
    expect(sortNodes(snapPoints(d))).toEqual(['2,0.5']);
    const [x, y] = isoToScreen(2, 0.5);
    expect(snapToNode(d, x + 0.05, y, snapPoints(d))).toEqual([2, 0.5]);
    // A line may start or end there.
    expect(addStroke(d, [2, 0.5], [3, 0.5]).ok).toBe(true);
  });

  it('while drawing, offers where the new line would cross a drawn one', () => {
    // A d-line from (0,0) to (2,1). From (1,1), a b-line meets it at (1, 1/2)
    // and an e-line at (2/3, 1/3) (a horizontal one would at (4/3, 2/3)).
    const d = draw(iso(), [0, 0], [2, 1]);
    expect(snapPoints(d)).toEqual([]);
    expect(sortNodes(snapPoints(d, [1, 1]))).toEqual(sortNodes([[1, 0.5], [2 / 3, 1 / 3]]));
    // From (0,1) only a horizontal line would meet it between nodes.
    expect(snapPoints(d, [0, 1])).toEqual([]);
    expect(addStroke(d, [1, 1], [1, 0.5]).ok).toBe(true);
  });
});
