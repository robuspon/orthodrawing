/**
 * Placement of the views in the European (first-angle) system:
 * plan below the front view, aligned in x; left profile to the right of the
 * front view, aligned in z; at least one unit between views.
 */
import type { BBox } from '../segments';
import type { ViewKind } from '../views';

export type PlacementIssue =
  | 'incomplete'
  | 'in-row'
  | 'top-right'
  | 'top-left'
  | 'top-above'
  | 'top-misaligned'
  | 'left-left'
  | 'left-below'
  | 'left-above'
  | 'left-misaligned'
  | 'too-close';

export interface PlacementResult {
  ok: boolean;
  issues: PlacementIssue[];
}

export const MIN_GAP = 1;

export function checkPlacement(w: Partial<Record<ViewKind, BBox>>): PlacementResult {
  const issues: PlacementIssue[] = [];
  const { front, top, left } = w;
  let tooClose = false;

  if (front && top) {
    if (top.maxY <= front.minY) {
      if (top.minX !== front.minX) issues.push('top-misaligned');
      else if (front.minY - top.maxY < MIN_GAP) tooClose = true;
    } else if (top.minY >= front.maxY) issues.push('top-above');
    else if (top.minX >= front.maxX) {
      issues.push(left && left.minX >= top.maxX ? 'in-row' : 'top-right');
    } else if (top.maxX <= front.minX) issues.push('top-left');
    else issues.push('top-misaligned');
  }

  if (front && left) {
    if (left.minX >= front.maxX) {
      if (left.minY !== front.minY) {
        if (!issues.includes('in-row')) issues.push('left-misaligned');
      } else if (left.minX - front.maxX < MIN_GAP) tooClose = true;
    } else if (left.maxX <= front.minX) issues.push('left-left');
    else if (left.maxY <= front.minY) issues.push('left-below');
    else issues.push('left-above');
  }

  if (tooClose) issues.push('too-close');
  if (!front || !top || !left) issues.unshift('incomplete');
  return { ok: issues.length === 0, issues };
}
