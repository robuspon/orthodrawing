/** Exercise model shared by the teacher (create) and student (solve) flows. */
import type { Piece } from '../piece';
import type { ProfileSide } from '../views';

export type ExerciseMode = 'toViews' | 'toPiece';

export interface Exercise {
  title: string;
  mode: ExerciseMode;
  piece: Piece;
  /** "3D to views" only: hidden edges must be drawn as dashed lines and are graded. */
  gradeHidden?: boolean;
  /** Profile asked for (both modes). Absent means the left one. */
  profileSide?: ProfileSide;
}

export const MAX_TITLE_LENGTH = 80;
