/** User-facing names of the three view slots, given the profile asked for. */
import { type ProfileSide, type ViewKind, projectionOf } from '../core/views';
import { t } from '../i18n';

/** "Alzado", "Planta", "Perfil izquierdo" / "Perfil derecho". */
export function viewName(kind: ViewKind, side: ProfileSide): string {
  return t.views[projectionOf(kind, side) as keyof typeof t.views];
}

/** With article, for sentences: "el alzado", "el perfil derecho". */
export function viewNameArticle(kind: ViewKind, side: ProfileSide): string {
  return t.viewsArticle[projectionOf(kind, side) as keyof typeof t.viewsArticle];
}
