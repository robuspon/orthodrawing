/**
 * Grading of the "views to 3D" exercise. The student's piece is never
 * compared with the teacher's: only its views are. Any piece whose front,
 * top and profile views (visible edges, and hidden ones when the exercise
 * shows them) equal the target ones is correct.
 * Views are compared up to translation, so the piece may sit anywhere in
 * the grid.
 */
import { countFilled, type Piece } from '../piece';
import { type Node2, type SegKey, type SegSet, bbox, translate } from '../segments';
import { DEFAULT_PROFILE, type ProfileSide, VIEW_KINDS, type ViewKind, computeViews } from '../views';
import { type ViewShape, normalizeView } from './expected';
import { voteTranslations } from './gradeToViews';

export interface ViewComparison {
  kind: ViewKind;
  correct: boolean;
  /** Student's visible edges, moved to the target view's coordinates. */
  student: SegSet;
  /** Student lines that the target view does not have. */
  extra: SegKey[];
  /** Target lines that the student's view does not have. */
  missing: SegKey[];
  /** Student's hidden edges, moved like `student` (empty unless hidden edges are compared). */
  studentHidden: SegSet;
  extraHidden: SegKey[];
  missingHidden: SegKey[];
}

export interface ToPieceGrade {
  views: Record<ViewKind, ViewComparison>;
  empty: boolean;
  allCorrect: boolean;
}

export type TargetViews = Record<ViewKind, ViewShape>;

export function targetViews(p: Piece, side: ProfileSide = DEFAULT_PROFILE): TargetViews {
  const v = computeViews(p, side);
  return {
    front: normalizeView(v.front.visible, v.front.hidden),
    top: normalizeView(v.top.visible, v.top.hidden),
    profile: normalizeView(v.profile.visible, v.profile.hidden),
  };
}

function countIn(a: Iterable<SegKey>, b: ReadonlySet<SegKey>): number {
  let n = 0;
  for (const k of a) if (b.has(k)) n++;
  return n;
}

/**
 * Aligns the student's view with the target view (translation with most
 * matching segments; ties go to the smallest shift) and lists differences.
 */
export function compareView(
  kind: ViewKind,
  target: SegSet,
  student: SegSet,
  hidden?: { target: SegSet; student: SegSet },
): ViewComparison {
  let best: { offset: Node2; matched: number } = { offset: [0, 0], matched: countIn(student, target) };
  const studentBox = bbox(student);
  const targetBox = bbox(target);
  if (studentBox && targetBox) {
    const candidates: Node2[] = [
      [targetBox.minX - studentBox.minX, targetBox.minY - studentBox.minY],
      ...voteTranslations(student, [...target], 6).map(([x, y]): Node2 => [-x, -y]),
    ];
    for (const offset of candidates) {
      const matched = countIn(translate(student, offset[0], offset[1]), target);
      const shorter = Math.abs(offset[0]) + Math.abs(offset[1]) < Math.abs(best.offset[0]) + Math.abs(best.offset[1]);
      if (matched > best.matched || (matched === best.matched && shorter)) best = { offset, matched };
    }
  }
  const moved = translate(student, best.offset[0], best.offset[1]);
  const extra = [...moved].filter((k) => !target.has(k)).sort();
  const missing = [...target].filter((k) => !moved.has(k)).sort();
  // Hidden edges follow the alignment of the visible ones.
  const studentHidden: SegSet = hidden ? translate(hidden.student, best.offset[0], best.offset[1]) : new Set();
  const extraHidden = hidden ? [...studentHidden].filter((k) => !hidden.target.has(k)).sort() : [];
  const missingHidden = hidden ? [...hidden.target].filter((k) => !studentHidden.has(k)).sort() : [];
  const correct = extra.length === 0 && missing.length === 0 && extraHidden.length === 0 && missingHidden.length === 0;
  return { kind, correct, student: moved, extra, missing, studentHidden, extraHidden, missingHidden };
}

/** `side` must be the one the target views were computed with. `withHidden`: compare hidden edges too. */
export function gradeToPiece(target: TargetViews, student: Piece, side: ProfileSide = DEFAULT_PROFILE, withHidden = false): ToPieceGrade {
  const studentViews = computeViews(student, side);
  const views = {} as Record<ViewKind, ViewComparison>;
  for (const kind of VIEW_KINDS) {
    const s = normalizeView(studentViews[kind].visible, studentViews[kind].hidden);
    views[kind] = compareView(kind, target[kind].visible, s.visible, withHidden ? { target: target[kind].hidden, student: s.hidden } : undefined);
  }
  const empty = countFilled(student) === 0;
  return { views, empty, allCorrect: !empty && VIEW_KINDS.every((k) => views[k].correct) };
}

