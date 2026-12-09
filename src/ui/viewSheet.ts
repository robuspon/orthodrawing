/**
 * SVG rendering of the three views in the European (first-angle) layout:
 * front view top-left, top view below it, left profile to its right.
 */
import type { Piece } from '../core/piece';
import { type SegKey, segEndpoints } from '../core/segments';
import type { ViewKind, Views } from '../core/views';
import { es } from '../i18n/es';
import { svg } from './dom';

/** Separation (units) between views in the layout. */
export const VIEW_GAP = 1;

export interface ViewOrigins {
  /** Lower-left corner of each view frame, in sheet units (v up). */
  origins: Record<ViewKind, [number, number]>;
  width: number;
  height: number;
}

export function europeanLayout(p: Pick<Piece, 'nx' | 'ny' | 'nz'>, gap = VIEW_GAP): ViewOrigins {
  return {
    origins: {
      top: [0, 0],
      front: [0, p.ny + gap],
      left: [p.nx + gap, p.ny + gap],
    },
    width: p.nx + gap + p.ny,
    height: p.ny + gap + p.nz,
  };
}

export interface SheetOptions {
  showHidden: boolean;
  /** Pixels per unit (the SVG scales to its container anyway). */
  unit?: number;
}

const MARGIN = 1.2;

/** Builds an SVG with the three views, labels and a light dot grid. */
export function renderViewsSheet(piece: Piece, views: Views, opts: SheetOptions): SVGSVGElement {
  const S = opts.unit ?? 40;
  const lay = europeanLayout(piece);
  const W = lay.width + 2 * MARGIN;
  const H = lay.height + 2 * MARGIN;
  const root = svg('svg', { viewBox: `0 0 ${W * S} ${H * S}`, class: 'views-sheet', role: 'img' });
  const tx = (u: number) => (u + MARGIN) * S;
  const ty = (v: number) => (H - MARGIN - v) * S;

  const dots = svg('g', { class: 'dots' });
  for (let v = -1; v <= lay.height + 1; v++)
    for (let u = -1; u <= lay.width + 1; u++) dots.append(svg('circle', { cx: tx(u), cy: ty(v), r: S * 0.04 }));
  root.append(dots);

  const labelFor: Record<ViewKind, string> = { front: es.views.front, top: es.views.top, left: es.views.left };
  const order: ViewKind[] = ['front', 'top', 'left'];
  const titles: string[] = [];
  for (const kind of order) {
    const view = views[kind];
    const [ox, oy] = lay.origins[kind];
    const g = svg('g', { class: `view view-${kind}` });
    g.append(svg('rect', { class: 'frame', x: tx(ox), y: ty(oy + view.height), width: view.width * S, height: view.height * S }));
    if (opts.showHidden) appendSegments(g, view.hidden, ox, oy, tx, ty, 'seg hidden');
    appendSegments(g, view.visible, ox, oy, tx, ty, 'seg visible');
    const labelY = kind === 'top' ? ty(oy) + S * 0.7 : ty(oy + view.height) - S * 0.3;
    const label = svg('text', { class: 'view-label', x: tx(ox + view.width / 2), y: labelY, 'text-anchor': 'middle', 'font-size': S * 0.42 });
    label.textContent = labelFor[kind];
    g.append(label);
    root.append(g);
    titles.push(labelFor[kind]);
  }
  root.setAttribute('aria-label', titles.join(', '));
  return root;
}

export function appendSegments(
  parent: SVGElement,
  segs: Iterable<SegKey>,
  ox: number,
  oy: number,
  tx: (u: number) => number,
  ty: (v: number) => number,
  className: string,
): void {
  for (const k of segs) {
    const [a, b] = segEndpoints(k);
    parent.append(svg('line', { class: className, x1: tx(a[0] + ox), y1: ty(a[1] + oy), x2: tx(b[0] + ox), y2: ty(b[1] + oy) }));
  }
}
