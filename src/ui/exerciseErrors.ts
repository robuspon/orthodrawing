import { ExerciseError } from '../core/share/codec';
import { t } from '../i18n';

/** User-facing message for an error raised while opening an exercise. */
export function exerciseErrorMessage(err: unknown): string {
  if (err instanceof ExerciseError) {
    if (err.code === 'format') return t.open.errors.format;
    if (err.code === 'version') return t.open.errors.version;
    return t.open.errors.damaged;
  }
  return t.open.errors.format;
}
