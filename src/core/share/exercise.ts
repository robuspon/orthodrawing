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

export interface Exercise {
  title: string;
  mode: ExerciseMode;
  piece: Piece;
  /** "3D to views" only: hidden edges must be drawn as dashed lines and are graded. */
  gradeHidden?: boolean;
  /** "3D to views" only. Absent means limited. */
  rotation?: RotationMode;
  /** Profile asked for (both modes). Absent means the left one. */
  profileSide?: ProfileSide;
}

export const MAX_TITLE_LENGTH = 80;
