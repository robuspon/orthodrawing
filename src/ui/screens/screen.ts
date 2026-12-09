import type { Exercise } from '../../core/share/exercise';

export interface Screen {
  readonly element: HTMLElement;
  dispose(): void;
}

/** Where the "back" link of an exercise screen goes. */
export interface BackTarget {
  label: string;
  go: () => void;
}

export interface Navigator {
  goHome(error?: string): void;
  goPractice(): void;
  goCreate(): void;
  goOpen(): void;
  goExercise(exercise: Exercise, back?: BackTarget): void;
}
