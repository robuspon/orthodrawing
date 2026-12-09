import { es } from '../../i18n/es';
import { h } from '../dom';
import type { Navigator, Screen } from './screen';

export function homeScreen(nav: Navigator, error?: string): Screen {
  const card = (title: string, desc: string, onclick: () => void) =>
    h(
      'button',
      { class: 'home-card', type: 'button', onclick },
      h('span', { class: 'home-card-title' }, title),
      h('span', { class: 'home-card-desc' }, desc),
    );
  const element = h(
    'main',
    { class: 'home' },
    h('h1', {}, es.appTitle),
    h('p', { class: 'subtitle' }, es.appSubtitle),
    error && h('p', { class: 'error-banner', role: 'alert' }, error),
    h(
      'div',
      { class: 'home-cards' },
      card(es.home.create, es.home.createDesc, () => nav.goCreate()),
      card(es.home.open, es.home.openDesc, () => nav.goOpen()),
      card(es.home.practice, es.home.practiceDesc, () => nav.goPractice()),
    ),
  );
  return { element, dispose: () => element.remove() };
}
