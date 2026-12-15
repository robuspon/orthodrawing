import { SAMPLES } from '../core/samples';
import { type Exercise, isIsoAnswer } from '../core/share/exercise';
import { t } from '../i18n';
import { h } from './dom';

/** Opens a sample through a function, so its title follows the language when the screen is rebuilt. */
export function samplesList(open: (ex: () => Exercise) => void): HTMLElement {
  return h(
    'ul',
    { class: 'sample-list' },
    ...SAMPLES.map((s) =>
      h(
        'li',
        {},
        h(
          'button',
          { class: 'sample', type: 'button', onclick: () => open(() => ({ ...s.exercise, title: t.samples.titles[s.key] })) },
          h('span', { class: 'sample-level' }, t.samples.level(s.level)),
          h('span', { class: 'sample-title' }, t.samples.titles[s.key]),
          h('span', { class: 'badge-inline' }, s.exercise.mode === 'toViews' ? t.exercise.modeToViews : t.exercise.modeToPiece),
          isIsoAnswer(s.exercise) && h('span', { class: 'badge-inline' }, t.exercise.isoBadge),
        ),
      ),
    ),
  );
}
