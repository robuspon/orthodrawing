import { describe, expect, it } from 'vitest';
import {
  FINE,
  decomposeFine,
  decomposeIso,
  isoBBox,
  isoDirection,
  isoEndpoints,
  isoLines,
  isoToScreen,
  mirrorIso,
  normalizeIso,
  screenToIso,
  toFine,
  translateIso,
} from '../src/core/iso/isoLattice';

describe('isometric lattice', () => {
  it('recognises the six lattice directions, in both senses', () => {
    expect(isoDirection([0, 0], [3, 0])).toEqual({ dir: 'a', steps: 3 });
    expect(isoDirection([0, 2], [0, 0])).toEqual({ dir: 'b', steps: -2 });
    expect(isoDirection([1, 1], [3, 3])).toEqual({ dir: 'c', steps: 2 });
    expect(isoDirection([0, 0], [4, 2])).toEqual({ dir: 'd', steps: 2 });
    expect(isoDirection([0, 0], [-1, -2])).toEqual({ dir: 'e', steps: -1 });
    expect(isoDirection([0, 1], [1, 0])).toEqual({ dir: 'f', steps: 1 });
  });

  it('rejects other directions and zero-length lines', () => {
    expect(isoDirection([0, 0], [3, 1])).toBeNull();
    expect(isoDirection([0, 0], [1, -2])).toBeNull();
    expect(isoDirection([0, 0], [3, 2])).toBeNull();
    expect(isoDirection([2, 2], [2, 2])).toBeNull();
  });

  it('splits a lattice line into FINE pieces per unit, whatever its sense', () => {
    const k = decomposeIso([0, 0], [1, 0])!;
    expect(k).toHaveLength(FINE);
    expect(k[0]).toBe('0,0,a');
    expect(decomposeIso([1, 0], [0, 0])).toEqual(k);
    expect(decomposeIso([0, 0], [4, 2])).toHaveLength(2 * FINE);
    expect(decomposeIso([0, 0], [2, 0.5])).toBeNull();
  });

  it('accepts line ends at crossing points (1/2 and 1/3 of a unit)', () => {
    expect(decomposeIso([0.5, 0], [2, 0])).toHaveLength(9);
    expect(decomposeIso([0, 0], [2 / 3, 1 / 3])).toHaveLength(2);
    expect(() => toFine([0.25, 0])).toThrow(RangeError);
  });

  it('round-trips endpoints', () => {
    for (const k of ['3,4,a', '3,4,b', '3,4,c', '3,4,d', '3,4,e', '3,4,f', '-1,-2,f']) {
      const [a, b] = isoEndpoints(k);
      expect(decomposeFine(a, b)).toEqual([k]);
    }
  });

  it('places the lattice on screen with unit edges at 30°', () => {
    const [ax, ay] = isoToScreen(1, 0);
    expect(Math.hypot(ax, ay)).toBeCloseTo(1);
    expect(Math.atan2(ay, ax) * (180 / Math.PI)).toBeCloseTo(30);
    expect(isoToScreen(1, 1)).toEqual([0, 1]);
    const [lx, ly] = isoToScreen(2, 1);
    expect(Math.hypot(lx, ly)).toBeCloseTo(Math.sqrt(3));
    const [p, q] = screenToIso(...isoToScreen(2.5, -1));
    expect(p).toBeCloseTo(2.5);
    expect(q).toBeCloseTo(-1);
  });

  it('translates, boxes and normalizes', () => {
    const s = new Set(decomposeIso([1, 2], [3, 2]));
    expect(isoBBox(s)).toEqual({ minP: 6, minQ: 12, maxP: 18, maxQ: 12 });
    expect([...normalizeIso(s)].sort()).toEqual([...new Set(decomposeIso([0, 0], [2, 0]))].sort());
    expect([...translateIso(s, -6, -12)].sort()).toEqual([...normalizeIso(s)].sort());
    expect(isoBBox([])).toBeNull();
  });

  it('mirrors horizontally by swapping p and q', () => {
    const s = new Set([...decomposeIso([0, 0], [2, 1])!, ...decomposeIso([0, 1], [1, 0])!]);
    const m = mirrorIso(s);
    expect([...m].sort()).toEqual([...new Set([...decomposeIso([0, 0], [1, 2])!, ...decomposeIso([1, 0], [0, 1])!])].sort());
    expect([...mirrorIso(m)].sort()).toEqual([...s].sort());
  });

  it('joins contiguous collinear pieces into lines', () => {
    const s = new Set([...decomposeIso([0, 0], [1, 0])!, ...decomposeIso([1, 0], [3, 0])!, ...decomposeIso([0, 0], [0, 1])!, ...decomposeIso([4, 0], [5, 0])!]);
    expect(isoLines(s)).toEqual([
      { dir: 'a', from: [0, 0], to: [3 * FINE, 0], length: 3 * FINE },
      { dir: 'b', from: [0, 0], to: [0, FINE], length: FINE },
      { dir: 'a', from: [4 * FINE, 0], to: [5 * FINE, 0], length: FINE },
    ]);
  });
});
