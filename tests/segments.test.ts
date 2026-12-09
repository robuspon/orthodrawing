import { describe, expect, it } from 'vitest';
import { bbox, decompose, isValidDirection, keyFromNodes, mapSegments, normalize, segEndpoints } from '../src/core/segments';
import { sorted } from './helpers';

describe('unit segments', () => {
  it('builds keys from neighbouring nodes in both orders', () => {
    expect(keyFromNodes([0, 0], [1, 0])).toBe('0,0,h');
    expect(keyFromNodes([1, 0], [0, 0])).toBe('0,0,h');
    expect(keyFromNodes([2, 3], [2, 2])).toBe('2,2,v');
    expect(keyFromNodes([1, 1], [0, 0])).toBe('0,0,p');
    expect(keyFromNodes([0, 1], [1, 0])).toBe('0,0,n');
    expect(keyFromNodes([0, 0], [2, 0])).toBeNull();
    expect(keyFromNodes([0, 0], [0, 0])).toBeNull();
  });

  it('round-trips endpoints', () => {
    for (const k of ['3,4,h', '3,4,v', '3,4,p', '3,4,n', '-1,-2,n']) {
      const [a, b] = segEndpoints(k);
      expect(keyFromNodes(a, b)).toBe(k);
    }
  });

  it('accepts only horizontal, vertical and 45° directions', () => {
    expect(isValidDirection([0, 0], [3, 0])).toBe(true);
    expect(isValidDirection([0, 0], [0, -2])).toBe(true);
    expect(isValidDirection([0, 0], [-2, 2])).toBe(true);
    expect(isValidDirection([0, 0], [2, 1])).toBe(false);
    expect(isValidDirection([1, 1], [1, 1])).toBe(false);
  });

  it('decomposes long segments into unit segments', () => {
    expect(decompose([0, 0], [3, 0])).toEqual(['0,0,h', '1,0,h', '2,0,h']);
    expect(decompose([2, 0], [0, 2])).toEqual(['1,0,n', '0,1,n']);
    expect(decompose([0, 0], [2, 1])).toBeNull();
  });

  it('merges overlapping segments through sets', () => {
    const s = new Set([...decompose([0, 0], [3, 0])!, ...decompose([1, 0], [4, 0])!]);
    expect(s.size).toBe(4);
  });

  it('maps, normalizes and measures sets', () => {
    const s = new Set(['2,3,p', '3,3,h']);
    expect(bbox(s)).toEqual({ minX: 2, minY: 3, maxX: 4, maxY: 4 });
    expect(sorted(normalize(s))).toEqual(['0,0,p', '1,0,h']);
    // Mirror in x: a "/" becomes a "\".
    expect(sorted(mapSegments(['0,0,p'], ([x, y]) => [-x, y]))).toEqual(['-1,0,n']);
  });
});
