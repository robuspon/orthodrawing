import { es } from '../../i18n/es';
import { SAMPLES } from '../../core/samples';
import { h } from '../dom';
import { samplesList } from '../samplesList';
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
    SAMPLES.length > 0 &&
      h('section', { class: 'home-samples' }, h('h2', {}, es.open.samples), h('p', { class: 'subtitle small' }, es.home.samplesDesc), samplesList((ex) => nav.goExercise(ex))),
    h('footer', { class: 'home-footer' }, es.home.privacy),
  );
  return { element, dispose: () => element.remove() };
}
