/** Exercise model shared by the teacher (create) and student (solve) flows. */
import type { Piece } from '../piece';

export type ExerciseMode = 'toViews' | 'toPiece';

export interface Exercise {
  title: string;
  mode: ExerciseMode;
  piece: Piece;
  /** "3D to views" only: hidden edges must be drawn as dashed lines and are graded. */
  gradeHidden?: boolean;
}

export const MAX_TITLE_LENGTH = 80;
