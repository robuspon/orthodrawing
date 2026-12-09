import type { Exercise } from '../../core/share/exercise';
import { es } from '../../i18n/es';
import { h } from '../dom';
import type { BackTarget } from './screen';

/** Asks before leaving an exercise with work in progress (back link and closing/reloading the tab). */
export function guardLeaving(isDirty: () => boolean): () => void {
  const onBeforeUnload = (e: BeforeUnloadEvent) => {
    if (isDirty()) e.preventDefault();
  };
  window.addEventListener('beforeunload', onBeforeUnload);
  return () => window.removeEventListener('beforeunload', onBeforeUnload);
}

export function exerciseHeader(ex: Exercise, back: BackTarget, instructions: string, isDirty: () => boolean = () => false): HTMLElement {
  return h(
    'header',
    { class: 'topbar' },
    h(
      'button',
      {
        class: 'link-button',
        type: 'button',
        onclick: () => {
          if (!isDirty() || window.confirm(es.exercise.leaveConfirm)) back.go();
        },
      },
      '← ',
      back.label,
    ),
    h('h1', {}, ex.title),
    h('span', { class: 'badge-inline' }, ex.mode === 'toViews' ? es.exercise.modeToViews : es.exercise.modeToPiece),
    h('p', { class: 'topbar-note' }, instructions),
  );
}
