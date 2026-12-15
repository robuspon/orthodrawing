import { type Exercise, isIsoAnswer } from '../../core/share/exercise';
import { DEFAULT_PROFILE } from '../../core/views';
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

export function exerciseHeader(ex: Exercise, back: BackTarget | null, instructions: string, isDirty: () => boolean = () => false): HTMLElement {
  return h(
    'header',
    { class: 'topbar' },
    // Opened from a shared link: the student stays in the exercise (no way back to the app).
    back &&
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
    // Which profile is asked for: the student has to know it before drawing.
    ex.mode === 'toViews' && h('span', { class: 'badge-inline' }, t.views[ex.profileSide ?? DEFAULT_PROFILE]),
    isIsoAnswer(ex) && h('span', { class: 'badge-inline' }, t.exercise.isoBadge),
    h('p', { class: 'topbar-note' }, instructions),
  );
}
