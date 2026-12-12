import { t } from '../../i18n';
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
    h('h1', {}, t.appTitle),
    h('p', { class: 'subtitle' }, t.appSubtitle),
    error && h('p', { class: 'error-banner', role: 'alert' }, error),
    h(
      'div',
      { class: 'home-cards' },
      card(t.home.create, t.home.createDesc, () => nav.goCreate()),
      card(t.home.open, t.home.openDesc, () => nav.goOpen()),
      card(t.home.practice, t.home.practiceDesc, () => nav.goPractice()),
    ),
    SAMPLES.length > 0 &&
      h('section', { class: 'home-samples' }, h('h2', {}, t.open.samples), h('p', { class: 'subtitle small' }, t.home.samplesDesc), samplesList((ex) => nav.goExercise(ex))),
    h('footer', { class: 'home-footer' }, t.home.privacy),
  );
  return { element, dispose: () => element.remove() };
}
