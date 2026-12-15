/** Exercise model shared by the teacher (create) and student (solve) flows. */
import type { Piece } from '../piece';
import type { ProfileSide } from '../views';

export type ExerciseMode = 'toViews' | 'toPiece';

/**
 * How the student may turn the piece in "3D to views": limited (never
 * straight from the front, a side or above, which would show the views),
 * not at all (initial view only), or freely.
 */
export type RotationMode = 'limited' | 'none' | 'free';
export const DEFAULT_ROTATION: RotationMode = 'limited';

/**
 * How the student answers "views to 3D": by building the piece with blocks,
 * or by drawing its isometric perspective (higher levels).
 */
export type AnswerMode = 'blocks' | 'iso';

export interface Exercise {
  title: string;
  mode: ExerciseMode;
  piece: Piece;
  /** "3D to views" and isometric answers: hidden edges must be drawn as dashed lines and are graded. */
  gradeHidden?: boolean;
  /** "3D to views" only. Absent means limited. */
  rotation?: RotationMode;
  /** Profile asked for (both modes). Absent means the left one. */
  profileSide?: ProfileSide;
  /** "Views to 3D" only. Absent means blocks. */
  answer?: AnswerMode;
  /** Isometric answers: side the perspective is seen from (front-left or front-right). Absent means left. */
  isoSide?: ProfileSide;
  /** "Views to 3D" only: the views shown include hidden edges (dashed), and a built piece must match them too. */
  viewsHidden?: boolean;
}

export const MAX_TITLE_LENGTH = 80;

/** True for a "views to 3D" exercise answered by drawing the isometric perspective. */
export const isIsoAnswer = (e: Pick<Exercise, 'mode' | 'answer'>): boolean => e.mode === 'toPiece' && e.answer === 'iso';

/** "Views to 3D" with hidden edges in the views shown to the student. */
export const viewsShowHidden = (e: Pick<Exercise, 'mode' | 'viewsHidden'>): boolean => e.mode === 'toPiece' && !!e.viewsHidden;

/** Hidden edges graded: in "3D to views" or in an isometric answer. */
export const gradesHidden = (e: Pick<Exercise, 'mode' | 'answer' | 'gradeHidden'>): boolean =>
  !!e.gradeHidden && (e.mode === 'toViews' || isIsoAnswer(e));
