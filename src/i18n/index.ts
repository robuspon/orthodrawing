/**
 * Active language. Every module reads texts through the live binding `t`,
 * so after `setLanguage` the screens are rebuilt to pick up the new texts.
 * The choice is kept in localStorage only: it never leaves the browser.
 */
import { ar } from './ar';
import { ca } from './ca';
import { de } from './de';
import { en } from './en';
import { es, type Messages } from './es';
import { eu } from './eu';
import { fr } from './fr';
import { gl } from './gl';
import { it } from './it';
import { pt } from './pt';
import { ru } from './ru';
import { zh } from './zh';

export type { Messages };

export type LangCode = 'es' | 'ca' | 'eu' | 'gl' | 'en' | 'fr' | 'de' | 'pt' | 'it' | 'ar' | 'ru' | 'zh';

export interface LangInfo {
  code: LangCode;
  /** Name of the language in that language. */
  name: string;
  /** BCP 47 tag for <html lang> and date formatting. */
  locale: string;
  rtl?: boolean;
}

/** In the order shown in the language picker. */
export const LANGS: readonly LangInfo[] = [
  { code: 'es', name: 'Español', locale: 'es-ES' },
  { code: 'ca', name: 'Català', locale: 'ca-ES' },
  { code: 'eu', name: 'Euskara', locale: 'eu-ES' },
  { code: 'gl', name: 'Galego', locale: 'gl-ES' },
  { code: 'en', name: 'English', locale: 'en-GB' },
  { code: 'fr', name: 'Français', locale: 'fr-FR' },
  { code: 'de', name: 'Deutsch', locale: 'de-DE' },
  { code: 'pt', name: 'Português', locale: 'pt-PT' },
  { code: 'it', name: 'Italiano', locale: 'it-IT' },
  { code: 'ar', name: 'العربية', locale: 'ar', rtl: true },
  { code: 'ru', name: 'Русский', locale: 'ru-RU' },
  { code: 'zh', name: '中文', locale: 'zh-CN' },
];

const DICTS: Record<LangCode, Messages> = { es, ca, eu, gl, en, fr, de, pt, it, ar, ru, zh };
const STORAGE_KEY = 'vistas3d.lang';

export let t: Messages = es;
export let lang: LangInfo = LANGS[0];

export function isLangCode(s: string): s is LangCode {
  return s in DICTS;
}

/** Saved choice, else the first browser language we support, else Spanish. */
export function initialLanguage(): LangCode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && isLangCode(saved)) return saved;
  } catch {
    // Storage may be unavailable (privacy settings): fall through.
  }
  for (const tag of navigator.languages ?? [navigator.language]) {
    const primary = tag.toLowerCase().split('-')[0];
    if (isLangCode(primary)) return primary;
  }
  return 'es';
}

/** Switches the active texts and updates <html lang/dir> and the page title. */
export function setLanguage(code: LangCode, remember = false): void {
  t = DICTS[code];
  lang = LANGS.find((l) => l.code === code)!;
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.lang = lang.locale;
    root.dir = lang.rtl ? 'rtl' : 'ltr';
    document.title = t.appTitle;
  }
  if (remember) {
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // Not saved: the language still applies to this visit.
    }
  }
}
