/** Open an exercise from a link (or code) or from a downloaded file; sample exercises. */
import { codeFromLink, decodeExercise, exerciseFromFile } from '../../core/share/codec';
import type { Exercise } from '../../core/share/exercise';
import { SAMPLES } from '../../core/samples';
import { es } from '../../i18n/es';
import { h } from '../dom';
import { exerciseErrorMessage } from '../exerciseErrors';
import type { Navigator, Screen } from './screen';

export function openScreen(nav: Navigator): Screen {
  const error = h('p', { class: 'error-banner', role: 'alert', hidden: true });
  const fail = (err: unknown) => {
    console.warn('Could not open exercise', err);
    error.textContent = exerciseErrorMessage(err);
    error.hidden = false;
  };
  const back = { label: es.open.title, go: () => nav.goOpen() };
  const open = (ex: Exercise) => nav.goExercise(ex, back);

  const linkInput = h('input', { type: 'text', class: 'text-input', placeholder: es.open.linkPlaceholder, 'aria-label': es.open.fromLink });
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

  const fileInput = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': es.open.fromFile });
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
    ? h(
        'section',
        { class: 'open-section' },
        h('h2', {}, es.open.samples),
        h(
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
        ),
      )
    : null;

  const element = h(
    'div',
    { class: 'screen open' },
    h(
      'header',
      { class: 'topbar' },
      h('button', { class: 'link-button', type: 'button', onclick: () => nav.goHome() }, '← ', es.common.back),
      h('h1', {}, es.open.title),
    ),
    h(
      'main',
      { class: 'open-main' },
      error,
      h(
        'section',
        { class: 'open-section' },
        h('h2', {}, es.open.fromLink),
        h('div', { class: 'row' }, linkInput, h('button', { class: 'tool primary', type: 'button', onclick: () => void openLink() }, es.open.open)),
      ),
      h('section', { class: 'open-section' }, h('h2', {}, es.open.fromFile), h('p', { class: 'note' }, es.open.fileHint), fileInput),
      samples,
    ),
  );
  return { element, dispose: () => element.remove() };
}
