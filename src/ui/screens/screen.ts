import type { Exercise } from '../../core/share/exercise';

export interface Screen {
  readonly element: HTMLElement;
  dispose(): void;
  /** True when rebuilding the screen (e.g. on a language change) would lose the user's work. */
  isDirty?(): boolean;
}

/** Where the "back" link of an exercise screen goes. */
export interface BackTarget {
  /** Read when the header is built, so it follows the active language. */
  label: () => string;
  go: () => void;
}

export interface Navigator {
  goHome(error?: string): void;
  goPractice(): void;
  goCreate(): void;
  goOpen(): void;
  /**
   * A function is called again when the screen is rebuilt, so texts in the exercise (sample titles) follow the language.
   * Without `back` the exercise goes back home; with `null` it has no way back (opened from a shared link).
   */
  goExercise(exercise: Exercise | (() => Exercise), back?: BackTarget | null): void;
}
