/** Built-in sample exercises, by increasing difficulty (filled in phase 8). */
import type { Exercise } from './share/exercise';

export interface Sample {
  level: string;
  exercise: Exercise;
}

export const SAMPLES: Sample[] = [];
