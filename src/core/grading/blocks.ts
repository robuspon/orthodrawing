/**
 * Groups drawn segments into blocks: connected components (segments sharing
 * a node), then merged while their bounding boxes touch or overlap (so the
 * outline of a hole stays with the outline around it).
 */
import { type BBox, type SegKey, bbox, segEndpoints } from '../segments';

export interface Block {
  segs: SegKey[];
  box: BBox;
}

export function boxesTouch(a: BBox, b: BBox): boolean {
  return a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;
}

export function findBlocks(segs: Iterable<SegKey>): Block[] {
  const parent = new Map<string, string>();
  const find = (n: string): string => {
    let r = n;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(n, r);
    return r;
  };
  const union = (a: string, b: string) => parent.set(find(a), find(b));
  const list = [...segs];
  for (const k of list) {
    const [a, b] = segEndpoints(k).map((n) => n.join(','));
    if (!parent.has(a)) parent.set(a, a);
    if (!parent.has(b)) parent.set(b, b);
    union(a, b);
  }
  const groups = new Map<string, SegKey[]>();
  for (const k of list) {
    const root = find(segEndpoints(k)[0].join(','));
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root)!.push(k);
  }
  let blocks: Block[] = [...groups.values()].map((g) => ({ segs: g, box: bbox(g)! }));

  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < blocks.length; i++)
      for (let j = i + 1; j < blocks.length; j++) {
        if (!boxesTouch(blocks[i].box, blocks[j].box)) continue;
        const segsIJ = [...blocks[i].segs, ...blocks[j].segs];
        blocks = [...blocks.filter((_, k) => k !== i && k !== j), { segs: segsIJ, box: bbox(segsIJ)! }];
        merged = true;
        break outer;
      }
  }
  // Stable order: top-left first.
  return blocks.sort((a, b) => b.box.maxY - a.box.maxY || a.box.minX - b.box.minX);
}
