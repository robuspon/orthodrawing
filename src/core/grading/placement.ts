/**
 * Placement of the views in the European (first-angle) system:
 * plan below the front view, aligned in x; the left profile to the right of
 * the front view, or the right profile to its left, aligned in z; at least
 * one unit between views.
 */
import type { BBox } from '../segments';
import { DEFAULT_PROFILE, type ProfileSide, type ViewKind } from '../views';

export type PlacementIssue =
  | 'incomplete'
  | 'in-row'
  | 'in-row-right'
  | 'top-right'
  | 'top-left'
  | 'top-above'
  | 'top-misaligned'
  | 'left-left'
  | 'left-below'
  | 'left-above'
  | 'left-misaligned'
  | 'right-right'
  | 'right-below'
  | 'right-above'
  | 'right-misaligned'
  | 'too-close';

export interface PlacementResult {
  ok: boolean;
  issues: PlacementIssue[];
}

export const MIN_GAP = 1;

export function checkPlacement(w: Partial<Record<ViewKind, BBox>>, side: ProfileSide = DEFAULT_PROFILE): PlacementResult {
  const issues: PlacementIssue[] = [];
  const { front, top, profile } = w;
  const inRow: PlacementIssue = side === 'left' ? 'in-row' : 'in-row-right';
  let tooClose = false;

  if (front && top) {
    if (top.maxY <= front.minY) {
      if (top.minX !== front.minX) issues.push('top-misaligned');
      else if (front.minY - top.maxY < MIN_GAP) tooClose = true;
    } else if (top.minY >= front.maxY) issues.push('top-above');
    else if (top.minX >= front.maxX) {
      issues.push(profile && profile.minX >= top.maxX ? inRow : 'top-right');
    } else if (top.maxX <= front.minX) issues.push('top-left');
    else issues.push('top-misaligned');
  }

  if (front && profile) {
    // Gap between the front view and the profile on the side where it belongs (negative: other side).
    const gap = side === 'left' ? profile.minX - front.maxX : front.minX - profile.maxX;
    if (gap >= 0) {
      if (profile.minY !== front.minY) {
        if (!issues.includes(inRow)) issues.push(side === 'left' ? 'left-misaligned' : 'right-misaligned');
      } else if (gap < MIN_GAP) tooClose = true;
    } else if (side === 'left' ? profile.maxX <= front.minX : profile.minX >= front.maxX) {
      if (!issues.includes(inRow)) issues.push(side === 'left' ? 'left-left' : 'right-right');
    } else if (profile.maxY <= front.minY) issues.push(side === 'left' ? 'left-below' : 'right-below');
    else issues.push(side === 'left' ? 'left-above' : 'right-above');
  }

  if (tooClose) issues.push('too-close');
  if (!front || !top || !profile) issues.unshift('incomplete');
  return { ok: issues.length === 0, issues };
}
