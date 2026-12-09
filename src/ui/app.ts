import { HASH_PREFIX, decodeExercise } from '../core/share/codec';
import type { Exercise } from '../core/share/exercise';
import { es } from '../i18n/es';
import { exerciseErrorMessage } from './exerciseErrors';
import { createScreen } from './screens/create';
import { homeScreen } from './screens/home';
import { openScreen } from './screens/open';
import { practiceScreen } from './screens/practice';
import type { BackTarget, Navigator, Screen } from './screens/screen';
import { toPieceScreen } from './screens/toPiece';
import { toViewsScreen } from './screens/toViews';

export function startApp(root: HTMLElement): void {
  let current: Screen | null = null;
  const show = (make: () => Screen) => {
    current?.dispose();
    current = make();
    root.replaceChildren(current.element);
    window.scrollTo(0, 0);
  };
  /** Removes the exercise from the address bar when leaving it. */
  const clearHash = () => {
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  };

  const nav: Navigator = {
    goHome: (error) => {
      clearHash();
      show(() => homeScreen(nav, error));
    },
    goPractice: () => {
      clearHash();
      show(() => practiceScreen(nav));
    },
    goCreate: () => {
      clearHash();
      show(() => createScreen(nav));
    },
    goOpen: () => {
      clearHash();
      show(() => openScreen(nav));
    },
    goExercise: (ex: Exercise, back?: BackTarget) => {
      const b = back ?? { label: es.common.back, go: () => nav.goHome() };
      show(() => (ex.mode === 'toViews' ? toViewsScreen(ex, b) : toPieceScreen(ex, b)));
    },
  };

  /** Opens the exercise carried in the URL fragment, if any. */
  const openFromHash = async (): Promise<boolean> => {
    if (!location.hash.startsWith(HASH_PREFIX)) return false;
    try {
      const ex = await decodeExercise(location.hash.slice(HASH_PREFIX.length));
      nav.goExercise(ex);
    } catch (err) {
      console.warn('Could not open exercise from link', err);
      nav.goHome(`${es.home.linkError} ${exerciseErrorMessage(err)}`);
    }
    return true;
  };

  window.addEventListener('hashchange', () => void openFromHash());
  void openFromHash().then((opened) => {
    if (!opened) nav.goHome();
  });
}
