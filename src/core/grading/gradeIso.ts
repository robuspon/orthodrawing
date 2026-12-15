/**
 * Grading of an isometric perspective drawn by the student.
 *
 * The drawing may be anywhere on the sheet: it is compared with the expected
 * perspective under the lattice translation that fits it best (candidates are
 * voted by pairing drawn and expected pieces of the same direction, then the
 * one with fewest errors wins). Everything is reported in sheet coordinates.
 *
 * Line types follow the "3D to views" rules (gradeToViews.ts): visible edges
 * must be solid. When hidden edges are graded they must be drawn too, dashed;
 * otherwise they are optional and any line type on them is accepted. A line
 * of the wrong type on an edge counts as one error.
 *
 * Typical mistakes are named, not graded differently:
 *   other-side: the drawing is the perspective seen from the other side;
 *   joints:     extra lines between blocks on a flat face (isoView.isoJoints).
 */
import type { DrawnLines } from '../drawing';
import { FINE, type IsoKey, type IsoSet, parseIso, translateIso } from '../iso/isoLattice';
import { computeIsoView, isoJoints, type IsoView } from '../iso/isoView';
import type { Piece } from '../piece';
import type { Node2 } from '../segments';
import { DEFAULT_PROFILE, type ProfileSide, featureEdges, otherSide } from '../views';

export interface ExpectedIso {
  side: ProfileSide;
  view: IsoView;
  /** The perspective from the other side, to recognise that mistake. */
  otherView: IsoView;
  /** Lines between blocks that are not edges (in the coordinates of `view`). */
  joints: IsoSet;
}

export function expectedIso(p: Piece, side: ProfileSide = DEFAULT_PROFILE): ExpectedIso {
  const edges = featureEdges(p);
  return {
    side,
    view: computeIsoView(p, side, edges),
    otherView: computeIsoView(p, otherSide(side), edges),
    joints: isoJoints(p, side, edges),
  };
}

export type IsoVariant = 'plain' | 'other-side';

export interface IsoGrade {
  /** Nothing drawn. */
  empty: boolean;
  /** 'other-side' when the drawing fits the perspective from the other side better (diagnosis). */
  variant: IsoVariant;
  correct: boolean;
  /** Translation (fine units) from the expected perspective to the sheet; null if nothing drawn. */
  offset: Node2 | null;
  /** Drawn pieces that should not be there. */
  extra: IsoKey[];
  /** Visible edges not drawn. */
  missing: IsoKey[];
  /** Hidden edges not drawn (only when hidden edges are graded). */
  missingHidden: IsoKey[];
  /** Drawn on an edge, but with the wrong line type. */
  wrongStyle: IsoKey[];
  /** Drawn on hidden edges when those are not graded (not penalized). */
  hiddenDrawn: IsoKey[];
  /** The extra pieces that are joints between blocks. */
  joints: IsoKey[];
  gradeHidden: boolean;
}

export interface IsoGradeOptions {
  /** Hidden edges must be drawn, dashed. */
  gradeHidden?: boolean;
}

/** Candidate translations considered after voting. */
const CANDIDATES = 8;

/** Translations (multiples of FINE) that put expected pieces on drawn pieces of the same direction, most voted first. */
export function voteIsoTranslations(expected: Iterable<IsoKey>, drawn: Iterable<IsoKey>, limit = CANDIDATES): Node2[] {
  const byDir = new Map<string, Array<[number, number]>>();
  for (const k of expected) {
    const { p, q, dir } = parseIso(k);
    if (!byDir.has(dir)) byDir.set(dir, []);
    byDir.get(dir)!.push([p, q]);
  }
  const votes = new Map<string, number>();
  for (const k of drawn) {
    const { p, q, dir } = parseIso(k);
    for (const [ep, eq] of byDir.get(dir) ?? []) {
      const dp = p - ep;
      const dq = q - eq;
      if (dp % FINE !== 0 || dq % FINE !== 0) continue;
      const id = `${dp},${dq}`;
      votes.set(id, (votes.get(id) ?? 0) + 1);
    }
  }
  return [...votes.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([id]) => id.split(',').map(Number) as unknown as Node2);
}

interface Placed {
  offset: Node2;
  visible: IsoSet;
  hidden: IsoSet;
  errors: number;
}

/** Errors of the drawing against a perspective placed at the given offset. */
function place(view: IsoView, offset: Node2, lines: DrawnLines, gradeHidden: boolean): Placed {
  const visible = translateIso(view.visible, offset[0], offset[1]);
  const hidden = translateIso(view.hidden, offset[0], offset[1]);
  let errors = 0;
  for (const k of visible) if (!lines.solid.has(k)) errors++; // missing or dashed
  for (const k of hidden) {
    if (!gradeHidden) continue;
    if (!lines.dashed.has(k)) errors++; // missing or solid
  }
  for (const set of [lines.solid, lines.dashed]) for (const k of set) if (!visible.has(k) && !hidden.has(k)) errors++;
  return { offset, visible, hidden, errors };
}

/** Best placement of a perspective on the drawing (fewest errors, then most voted). */
function bestPlacement(view: IsoView, lines: DrawnLines, gradeHidden: boolean): Placed {
  const drawn = [...lines.solid, ...lines.dashed];
  const candidates = voteIsoTranslations([...view.visible, ...view.hidden], drawn);
  let best: Placed | null = null;
  for (const c of candidates) {
    const p = place(view, c, lines, gradeHidden);
    if (!best || p.errors < best.errors) best = p;
  }
  // Nothing in common at all: compare in place, so every drawn line is extra.
  return best ?? place(view, [0, 0], lines, gradeHidden);
}

export function gradeIso(expected: ExpectedIso, lines: DrawnLines, opts: IsoGradeOptions = {}): IsoGrade {
  const gradeHidden = !!opts.gradeHidden;
  const drawn: IsoSet = new Set([...lines.solid, ...lines.dashed]);
  if (drawn.size === 0) {
    return {
      empty: true, variant: 'plain', correct: false, offset: null,
      extra: [], missing: [...expected.view.visible].sort(), missingHidden: gradeHidden ? [...expected.view.hidden].sort() : [],
      wrongStyle: [], hiddenDrawn: [], joints: [], gradeHidden,
    };
  }

  const plain = bestPlacement(expected.view, lines, gradeHidden);
  const other = bestPlacement(expected.otherView, lines, gradeHidden);
  // Only named when it clearly fits better: a symmetric piece looks the same from both sides.
  const variant: IsoVariant = plain.errors > 0 && other.errors * 2 < plain.errors ? 'other-side' : 'plain';

  const { visible, hidden, offset } = plain;
  const extra = [...drawn].filter((k) => !visible.has(k) && !hidden.has(k)).sort();
  const missing = [...visible].filter((k) => !drawn.has(k)).sort();
  const onHidden = [...hidden].filter((k) => !visible.has(k));
  const missingHidden = gradeHidden ? onHidden.filter((k) => !drawn.has(k)).sort() : [];
  const wrongStyle = [
    ...[...visible].filter((k) => lines.dashed.has(k)),
    ...(gradeHidden ? onHidden.filter((k) => lines.solid.has(k)) : []),
  ].sort();
  const hiddenDrawn = gradeHidden ? [] : onHidden.filter((k) => drawn.has(k)).sort();
  const joints = translateIso(expected.joints, offset[0], offset[1]);

  return {
    empty: false,
    variant,
    correct: variant === 'plain' && extra.length === 0 && missing.length === 0 && missingHidden.length === 0 && wrongStyle.length === 0,
    offset,
    extra,
    missing,
    missingHidden,
    wrongStyle,
    hiddenDrawn,
    joints: extra.filter((k) => joints.has(k)),
    gradeHidden,
  };
}
