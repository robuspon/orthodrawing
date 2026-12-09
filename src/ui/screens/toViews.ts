/** Exercise "from 3D to views": the student draws the three views of a given piece. */
import { createDrawing, sheetSizeFor } from '../../core/drawing';
import type { Piece } from '../../core/piece';
import { es } from '../../i18n/es';
import { h } from '../dom';
import { Editor3D } from '../editor3d/Editor3D';
import { Sheet2D } from '../sheet2d/Sheet2D';
import type { Navigator, Screen } from './screen';

export function toViewsScreen(nav: Navigator, piece: Piece, title: string): Screen {
  const { width, height } = sheetSizeFor(piece);
  const sheet = new Sheet2D(createDrawing(width, height));
  const viewer = new Editor3D(piece, { editable: false });

  const element = h(
    'div',
    { class: 'screen to-views' },
    h(
      'header',
      { class: 'topbar' },
      h('button', { class: 'link-button', type: 'button', onclick: () => nav.goHome() }, '← ', es.common.back),
      h('h1', {}, title),
      h('p', { class: 'topbar-note' }, es.toViews.instructions),
    ),
    h(
      'div',
      { class: 'split split-sheet' },
      h('section', { class: 'pane pane-sheet', 'aria-label': es.toViews.sheet }, sheet.element),
      h('section', { class: 'pane pane-3d', 'aria-label': es.toViews.piece }, viewer.element),
    ),
  );

  return {
    element,
    dispose: () => {
      sheet.dispose();
      viewer.dispose();
      element.remove();
    },
  };
}
