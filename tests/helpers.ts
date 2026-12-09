import { type SegKey, type SegSet, decompose, sortedKeys } from '../src/core/segments';

/** Unit segments of a polyline through the given nodes. */
export function poly(...nodes: Array<[number, number]>): SegKey[] {
  const out: SegKey[] = [];
  for (let i = 0; i + 1 < nodes.length; i++) {
    const part = decompose(nodes[i], nodes[i + 1]);
    if (!part) throw new Error(`Invalid test polyline step ${nodes[i]} -> ${nodes[i + 1]}`);
    out.push(...part);
  }
  return out;
}

/** Outline of the axis-aligned rectangle [x0,x1] × [y0,y1]. */
export function rect(x0: number, y0: number, x1: number, y1: number): SegKey[] {
  return poly([x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]);
}

export function segs(...parts: Array<SegKey | SegKey[]>): SegKey[] {
  return sortedKeys(new Set(parts.flat()));
}

export const sorted = (s: SegSet): SegKey[] => sortedKeys(s);
