/**
 * Language picker: a button with the current flag and name that opens a
 * listbox of all languages. A native <select> cannot show the flags.
 * Keyboard: Enter/Space/↓ open, ↑/↓/Home/End move, Enter selects, Esc closes.
 */
import { LANGS, type LangCode, lang, t } from '../i18n';
import { h } from './dom';
import { flagSvg } from './flags';

let pickId = 0;

export function languagePicker(onPick: (code: LangCode) => void): HTMLElement {
  const id = `lang-list-${++pickId}`;
  const button = h(
    'button',
    { class: 'lang-button', type: 'button', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': id, title: t.common.language },
    flagSvg(lang.code),
    h('span', { class: 'lang-name', lang: lang.locale, dir: 'auto' }, lang.name),
    h('span', { class: 'lang-caret', 'aria-hidden': 'true' }, '▾'),
  );
  button.setAttribute('aria-label', `${t.common.language}: ${lang.name}`);

  const options = LANGS.map((l) =>
    h(
      'li',
      { role: 'option', id: `${id}-${l.code}`, 'aria-selected': String(l.code === lang.code), 'data-code': l.code },
      flagSvg(l.code),
      // Only the name takes the language's direction, so every row keeps the flag on the same side.
      h('span', { lang: l.locale, dir: 'auto' }, l.name),
    ),
  );
  const list = h('ul', { class: 'lang-list', role: 'listbox', id, tabindex: '-1', 'aria-label': t.common.language, hidden: true }, ...options);
  const root = h('div', { class: 'lang-picker' }, button, list);

  let active = Math.max(0, LANGS.findIndex((l) => l.code === lang.code));
  const setActive = (i: number) => {
    active = (i + options.length) % options.length;
    options.forEach((o, j) => o.classList.toggle('active', j === active));
    list.setAttribute('aria-activedescendant', options[active].id);
    options[active].scrollIntoView({ block: 'nearest' });
  };
  const open = () => {
    list.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    setActive(active);
    list.focus();
    document.addEventListener('pointerdown', onOutside, true);
  };
  const close = (focusButton = true) => {
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onOutside, true);
    if (focusButton) button.focus();
  };
  const choose = (i: number) => {
    close();
    const code = LANGS[i].code;
    if (code !== lang.code) onPick(code);
  };
  const onOutside = (e: PointerEvent) => {
    if (!root.contains(e.target as Node)) close(false);
  };

  button.addEventListener('click', () => (list.hidden ? open() : close()));
  button.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      open();
    }
  });
  list.addEventListener('keydown', (e) => {
    const keys: Record<string, () => void> = {
      ArrowDown: () => setActive(active + 1),
      ArrowUp: () => setActive(active - 1),
      Home: () => setActive(0),
      End: () => setActive(options.length - 1),
      Enter: () => choose(active),
      ' ': () => choose(active),
      Escape: () => close(),
      Tab: () => close(false),
    };
    const fn = keys[e.key];
    if (!fn) return;
    if (e.key !== 'Tab') e.preventDefault();
    e.stopPropagation(); // keep editor shortcuts (R, D…) out of it
    fn();
  });
  options.forEach((o, i) => {
    o.addEventListener('pointermove', () => active !== i && setActive(i));
    o.addEventListener('click', () => choose(i));
  });
  return root;
}
