import { SAMPLES } from '../core/samples';
import type { Exercise } from '../core/share/exercise';
import { es } from '../i18n/es';
import { h } from './dom';

export function samplesList(open: (ex: Exercise) => void): HTMLElement {
  return h(
    'ul',
    { class: 'sample-list' },
    ...SAMPLES.map((s) =>
      h(
        'li',
        {},
        h(
          'button',
          { class: 'sample', type: 'button', onclick: () => open(s.exercise) },
          h('span', { class: 'sample-level' }, s.level),
          h('span', { class: 'sample-title' }, s.exercise.title),
          h('span', { class: 'badge-inline' }, s.exercise.mode === 'toViews' ? es.exercise.modeToViews : es.exercise.modeToPiece),
        ),
      ),
    ),
  );
}
