/** Exercise model shared by the teacher (create) and student (solve) flows. */
import type { Piece } from '../piece';

export type ExerciseMode = 'toViews' | 'toPiece';

export interface Exercise {
  title: string;
  mode: ExerciseMode;
  piece: Piece;
}

export const MAX_TITLE_LENGTH = 80;
