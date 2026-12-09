import { es } from '../../i18n/es';
import { h } from '../dom';
import type { Navigator, Screen } from './screen';

export function homeScreen(nav: Navigator): Screen {
  const card = (title: string, desc: string, onclick: (() => void) | null) =>
    h(
      'button',
      { class: 'home-card', type: 'button', disabled: !onclick, onclick: onclick ?? undefined },
      h('span', { class: 'home-card-title' }, title),
      h('span', { class: 'home-card-desc' }, desc),
      !onclick && h('span', { class: 'badge' }, es.home.soon),
    );
  const element = h(
    'main',
    { class: 'home' },
    h('h1', {}, es.appTitle),
    h('p', { class: 'subtitle' }, es.appSubtitle),
    h(
      'div',
      { class: 'home-cards' },
      card(es.home.create, es.home.createDesc, null),
      card(es.home.open, es.home.openDesc, null),
      card(es.home.practice, es.home.practiceDesc, () => nav.goPractice()),
    ),
  );
  return { element, dispose: () => element.remove() };
}
