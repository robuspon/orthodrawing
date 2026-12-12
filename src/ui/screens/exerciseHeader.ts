import type { Exercise } from '../../core/share/exercise';
import { t } from '../../i18n';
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
          if (!isDirty() || window.confirm(t.exercise.leaveConfirm)) back.go();
        },
      },
      h('span', { class: 'back-arrow', 'aria-hidden': 'true' }, '←'),
      ' ',
      back.label(),
    ),
    h('h1', {}, ex.title),
    h('span', { class: 'badge-inline' }, ex.mode === 'toViews' ? t.exercise.modeToViews : t.exercise.modeToPiece),
    h('p', { class: 'topbar-note' }, instructions),
  );
}
