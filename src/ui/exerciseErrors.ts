import { ExerciseError } from '../core/share/codec';
import { es } from '../i18n/es';

/** User-facing message for an error raised while opening an exercise. */
export function exerciseErrorMessage(err: unknown): string {
  if (err instanceof ExerciseError) {
    if (err.code === 'format') return es.open.errors.format;
    if (err.code === 'version') return es.open.errors.version;
    return es.open.errors.damaged;
  }
  return es.open.errors.format;
}
