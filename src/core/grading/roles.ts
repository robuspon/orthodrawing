/**
 * Positional roles of the drawn blocks: which view each block is, judging
 * only by where it is on the sheet (European layout).
 *
 * - Front view: the block at the top. If several blocks share the top row,
 *   the one with a block below it; otherwise the leftmost (left profile) or
 *   the rightmost (right profile).
 * - Plan: the nearest block below the front view, preferably overlapping
 *   it horizontally.
 * - Profile: the nearest block in the same row as the front view, on the
 *   side where the profile goes (right for the left profile, left for the
 *   right profile).
 *
 * Other blocks get no role. Grading uses these roles only to settle doubtful
 * assignments and to word its messages; shape matching decides otherwise.
 */
import type { BBox } from '../segments';
import { DEFAULT_PROFILE, type ProfileSide, type ViewKind } from '../views';

/** Where a block is, for messages ("the drawing at the top left"). */
export type BlockPos = 'topLeft' | 'top' | 'topRight' | 'below' | 'right' | 'left';

export interface BlockRole {
  kind: ViewKind;
  pos: BlockPos;
}

const overlapX = (a: BBox, b: BBox): number => Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
const overlapY = (a: BBox, b: BBox): number => Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);

/** Role of each block (same order as `boxes`), or null. */
export function blockRoles(boxes: BBox[], side: ProfileSide = DEFAULT_PROFILE): Array<BlockRole | null> {
  const roles: Array<BlockRole | null> = boxes.map(() => null);
  if (!boxes.length) return roles;
  const idx = boxes.map((_, i) => i);
  const topmost = idx.reduce((a, b) => (boxes[b].maxY > boxes[a].maxY || (boxes[b].maxY === boxes[a].maxY && boxes[b].minX < boxes[a].minX) ? b : a));
  const row = idx.filter((i) => overlapY(boxes[i], boxes[topmost]) > 0 || i === topmost);
  const below = (i: number) => idx.filter((j) => boxes[j].maxY <= boxes[i].minY);
  const hasBelow = (i: number) => below(i).some((j) => overlapX(boxes[i], boxes[j]) > 0);
  const byX = (a: number, b: number) => boxes[a].minX - boxes[b].minX;
  const candidates = row.filter(hasBelow).sort(byX);
  const pool = candidates.length ? candidates : [...row].sort(byX);
  const front = side === 'left' ? pool[0] : pool[pool.length - 1];
  const fb = boxes[front];

  const leftOf = row.some((i) => i !== front && boxes[i].maxX <= fb.minX);
  const rightOf = row.some((i) => i !== front && boxes[i].minX >= fb.maxX);
  roles[front] = { kind: 'front', pos: !leftOf ? 'topLeft' : !rightOf ? 'topRight' : 'top' };

  const plan = below(front).sort(
    (a, b) => Number(overlapX(boxes[b], fb) > 0) - Number(overlapX(boxes[a], fb) > 0) || boxes[b].maxY - boxes[a].maxY,
  )[0];
  if (plan !== undefined) roles[plan] = { kind: 'top', pos: 'below' };

  const sideBlocks = row.filter((i) => (side === 'left' ? boxes[i].minX >= fb.maxX : boxes[i].maxX <= fb.minX));
  const gap = (i: number) => (side === 'left' ? boxes[i].minX - fb.maxX : fb.minX - boxes[i].maxX);
  const profile = sideBlocks.sort((a, b) => gap(a) - gap(b))[0];
  if (profile !== undefined) roles[profile] = { kind: 'profile', pos: side === 'left' ? 'right' : 'left' };
  return roles;
}
