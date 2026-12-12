/** Open an exercise from a link (or code) or from a downloaded file; sample exercises. */
import { codeFromLink, decodeExercise, exerciseFromFile } from '../../core/share/codec';
import type { Exercise } from '../../core/share/exercise';
import { SAMPLES } from '../../core/samples';
import { t } from '../../i18n';
import { h } from '../dom';
import { exerciseErrorMessage } from '../exerciseErrors';
import { samplesList } from '../samplesList';
import type { Navigator, Screen } from './screen';

export function openScreen(nav: Navigator): Screen {
  const error = h('p', { class: 'error-banner', role: 'alert', hidden: true });
  const fail = (err: unknown) => {
    console.warn('Could not open exercise', err);
    error.textContent = exerciseErrorMessage(err);
    error.hidden = false;
  };
  const back = { label: () => t.open.title, go: () => nav.goOpen() };
  const open = (ex: Exercise | (() => Exercise)) => nav.goExercise(ex, back);

  const linkInput = h('input', { type: 'text', class: 'text-input', placeholder: t.open.linkPlaceholder, 'aria-label': t.open.fromLink });
  const openLink = async () => {
    error.hidden = true;
    try {
      open(await decodeExercise(codeFromLink(linkInput.value)));
    } catch (err) {
      fail(err);
    }
  };
  linkInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void openLink();
  });

  const fileInput = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': t.open.fromFile });
  fileInput.addEventListener('change', async () => {
    error.hidden = true;
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      open(await exerciseFromFile(await file.text()));
    } catch (err) {
      fail(err);
    } finally {
      fileInput.value = '';
    }
  });

  const samples = SAMPLES.length
    ? h('section', { class: 'open-section' }, h('h2', {}, t.open.samples), samplesList(open))
    : null;

  const element = h(
    'div',
    { class: 'screen open' },
    h(
      'header',
      { class: 'topbar' },
      h('button', { class: 'link-button', type: 'button', onclick: () => nav.goHome() }, h('span', { class: 'back-arrow', 'aria-hidden': 'true' }, '←'), ' ', t.common.back),
      h('h1', {}, t.open.title),
    ),
    h(
      'main',
      { class: 'open-main' },
      error,
      h(
        'section',
        { class: 'open-section' },
        h('h2', {}, t.open.fromLink),
        h('div', { class: 'row' }, linkInput, h('button', { class: 'tool primary', type: 'button', onclick: () => void openLink() }, t.open.open)),
      ),
      h('section', { class: 'open-section' }, h('h2', {}, t.open.fromFile), h('p', { class: 'note' }, t.open.fileHint), fileInput),
      samples,
    ),
  );
  return { element, dispose: () => element.remove() };
}
