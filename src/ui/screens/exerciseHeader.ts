import type { Exercise } from '../../core/share/exercise';
import { es } from '../../i18n/es';
import { h } from '../dom';
import type { BackTarget } from './screen';

export function exerciseHeader(ex: Exercise, back: BackTarget, instructions: string): HTMLElement {
  return h(
    'header',
    { class: 'topbar' },
    h('button', { class: 'link-button', type: 'button', onclick: () => back.go() }, '← ', back.label),
    h('h1', {}, ex.title),
    h('span', { class: 'badge-inline' }, ex.mode === 'toViews' ? es.exercise.modeToViews : es.exercise.modeToPiece),
    h('p', { class: 'topbar-note' }, instructions),
  );
}
