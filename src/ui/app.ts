import { HASH_PREFIX, decodeExercise } from '../core/share/codec';
import { type Exercise, isIsoAnswer } from '../core/share/exercise';
import { type LangCode, initialLanguage, setLanguage, t } from '../i18n';
import { h } from './dom';
import { exerciseErrorMessage } from './exerciseErrors';
import { languagePicker } from './langPicker';
import { createScreen } from './screens/create';
import { homeScreen } from './screens/home';
import { openScreen } from './screens/open';
import { practiceScreen } from './screens/practice';
import type { BackTarget, Navigator, Screen } from './screens/screen';
import { toIsoScreen } from './screens/toIso';
import { toPieceScreen } from './screens/toPiece';
import { toViewsScreen } from './screens/toViews';

export function startApp(root: HTMLElement): void {
  setLanguage(initialLanguage());
  let current: Screen | null = null;
  let currentMake: (() => Screen) | null = null;
  const show = (make: () => Screen, keepScroll = false) => {
    const scroll = window.scrollY;
    current?.dispose();
    current = make();
    currentMake = make;
    addLanguagePicker(current.element);
    root.replaceChildren(current.element);
    window.scrollTo(0, keepScroll ? scroll : 0);
  };

  /** Rebuilds the current screen in the new language (asking first if work would be lost). */
  const changeLanguage = (code: LangCode) => {
    if (current?.isDirty?.() && !window.confirm(t.common.languageChangeConfirm)) return;
    setLanguage(code, true);
    if (currentMake) show(currentMake, true);
    root.querySelector<HTMLElement>('.lang-button')?.focus();
  };

  /** At the end of the screen's top bar, or in the top corner of the home page. */
  const addLanguagePicker = (el: HTMLElement) => {
    const picker = languagePicker(changeLanguage);
    const bar = el.querySelector('header.topbar');
    if (bar) bar.append(picker);
    else el.prepend(h('div', { class: 'lang-corner' }, picker));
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
    goExercise: (exercise: Exercise | (() => Exercise), back?: BackTarget | null) => {
      const b = back === undefined ? { label: () => t.common.back, go: () => nav.goHome() } : back;
      show(() => {
        const ex = typeof exercise === 'function' ? exercise() : exercise;
        if (ex.mode === 'toViews') return toViewsScreen(ex, b);
        return isIsoAnswer(ex) ? toIsoScreen(ex, b) : toPieceScreen(ex, b);
      });
    },
  };

  /** Opens the exercise carried in the URL fragment, if any. */
  const openFromHash = async (): Promise<boolean> => {
    if (!location.hash.startsWith(HASH_PREFIX)) return false;
    try {
      const ex = await decodeExercise(location.hash.slice(HASH_PREFIX.length));
      // A student following the teacher's link only gets the exercise, not the rest of the app.
      nav.goExercise(ex, null);
    } catch (err) {
      console.warn('Could not open exercise from link', err);
      nav.goHome(`${t.home.linkError} ${exerciseErrorMessage(err)}`);
    }
    return true;
  };

  window.addEventListener('hashchange', () => void openFromHash());
  void openFromHash().then((opened) => {
    if (!opened) nav.goHome();
  });
}
