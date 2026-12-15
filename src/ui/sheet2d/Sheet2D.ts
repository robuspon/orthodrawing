/**
 * Interactive drawing sheet (SVG). Chained drawing: a left click starts a
 * segment, the next left click closes it and starts the next one from there.
 * Right click / Esc cancels the segment in progress; right click on a line
 * deletes it. Lines are solid or dashed (toolbar or key D). On touch screens
 * (no right click) tapping the start point again ends the chain, and the
 * Erase tool makes a tap delete the touched line.
 *
 * Reference guides: every group of drawn lines projects its bounding box
 * across the sheet (thin lines) and gets a shaded one-unit margin. They show
 * how views line up and how far apart they must be, without saying which
 * view goes where.
 *
 * The sheet uses the lattice of its drawing (lattice.ts): the square one, or
 * the isometric one for drawing a perspective. On the isometric sheet:
 * faint grid lines along the three axes and a legend tell which direction
 * is width, depth and height (it depends on the side the piece is seen
 * from); the line being drawn takes the colour of its axis (purple along a
 * wedge slope), then turns black once drawn
 * (red and orange are kept for grading marks); there
 * are no reference guides; lines may also end where they cross a line
 * already drawn (shown as hollow points); drawn lines are joined before
 * being shown so dashes run evenly.
 *
 * Size: the sheet fills its area, so its scale only changes when the window
 * does. If that would put the nodes closer than MIN_NODE_PX, it keeps that
 * spacing instead and scrolls: drag with the middle button, or with the
 * space bar held while the pointer is over the sheet; on touch screens,
 * slide a finger (a tap still draws).
 */
import {
  type Drawing,
  addStroke,
  clearDrawing,
  drawingSegments,
  drawnLines,
  latticeOf,
  nearestSegment,
  removeStrokeAt,
  snapPoints,
  snapToNode,
  strokeIndexAt,
  strokeProblem,
  strokeSegments,
} from '../../core/drawing';
import { findBlocks } from '../../core/grading/blocks';
import { MIN_GAP } from '../../core/grading/placement';
import { History } from '../../core/history';
import { type IsoDir, ISO_STEP, fromFine, isoLines, isoToScreen } from '../../core/iso/isoLattice';
import { type Lattice, isoStrokeDir } from '../../core/lattice';
import { DEFAULT_PROFILE, type ProfileSide } from '../../core/views';
import type { Node2, SegKey } from '../../core/segments';
import { t } from '../../i18n';
import { eraserIcon, h, isTyping, svg } from '../dom';
import { Toast } from '../toast';
import { appendSegments } from '../viewSheet';

export interface Sheet2DOptions {
  onChange?: (d: Drawing) => void;
  /** Isometric sheet: side the piece is seen from (sets which axis is width and which depth). */
  isoSide?: ProfileSide;
}

type Axis = 'width' | 'depth' | 'height' | 'slope';

/** Axis of a line direction on the isometric sheet, seen from the given side (see isoView.ts). */
function isoAxis(dir: IsoDir, side: ProfileSide): Axis {
  if (dir === 'c') return 'height';
  if (dir === 'a') return side === 'left' ? 'width' : 'depth';
  if (dir === 'b') return side === 'left' ? 'depth' : 'width';
  return 'slope';
}

const axisName = (a: Axis): string =>
  ({ width: t.sheet.axisWidth, depth: t.sheet.axisDepth, height: t.sheet.axisHeight, slope: t.sheet.axisSlope })[a];


/** Pixels per unit in SVG user space (the SVG is scaled to fit). */
export const SHEET_UNIT = 40;
const S = SHEET_UNIT;
const MARGIN = 0.6;
/** Max distance (units) from the pointer to a line for right-click deletion. */
const HIT_DIST = 0.3;
/** A finger needs a wider reach: this many screen pixels, but never more than MAX_TOUCH_HIT units. */
const TOUCH_HIT_PX = 20;
const MAX_TOUCH_HIT = 0.5;
/** Distance (units) from the pointer within which possible crossings of the line being drawn are shown. */
const NEAR_CROSSING = 1;
/** Smallest comfortable distance between nodes (px); below it the sheet keeps this spacing and scrolls. */
export const MIN_NODE_PX = 40;
/** A touch that moves more than this (px) is a slide (scrolling), not a tap. */
const TAP_SLOP = 10;

export class Sheet2D {
  readonly element: HTMLDivElement;
  /** Right-hand side of the toolbar, for screen-specific buttons. */
  readonly toolbarEnd: HTMLDivElement;
  /**
   * Area between the toolbar and the sheet (results, messages). Its height is
   * fixed from the start, so showing or hiding results never resizes the sheet.
   */
  readonly banner: HTMLDivElement;
  private readonly root: SVGSVGElement;
  private readonly guidesLayer: SVGGElement;
  private readonly solidBtn: HTMLButtonElement;
  private readonly dashedBtn: HTMLButtonElement;
  private readonly eraseBtn: HTMLButtonElement;
  /** Erase tool: a click or tap deletes the line under it. */
  private erasing = false;
  /** Reach (units) of the pointer when looking for a line to delete. */
  private hitDist = HIT_DIST;
  private readonly guidesToggle: HTMLInputElement;
  private dashed = false;
  private readonly strokesLayer: SVGGElement;
  private readonly overlayLayer: SVGGElement;
  private readonly hoverLayer: SVGGElement;
  private readonly previewLayer: SVGGElement;
  private readonly crossingsLayer: SVGGElement;
  private readonly history: History<Drawing>;
  private readonly lattice: Lattice;
  private readonly side: ProfileSide;
  /** Extra snapping points (crossings with drawn lines on the isometric sheet). */
  private extraNodes: Node2[] = [];
  /** The subset of extraNodes where two drawn lines actually cross (always shown). */
  private actualCrossings = new Set<string>();
  private readonly toast: Toast;
  private readonly undoBtn: HTMLButtonElement;
  private readonly redoBtn: HTMLButtonElement;
  private start: Node2 | null = null;
  private cursor: Node2 | null = null;
  private raw: [number, number] | null = null;
  private locked = false;
  /** Scrolling area around the SVG. */
  private readonly scroller: HTMLDivElement;
  private readonly panHint: HTMLSpanElement;
  private readonly resizeObserver: ResizeObserver;
  /** The sheet is bigger than its area (nodes at MIN_NODE_PX) and scrolls. */
  private scrollable = false;
  private spaceHeld = false;
  private pan: { id: number; x: number; y: number; left: number; top: number } | null = null;
  /** On a scrollable sheet, a touch acts on release, so that a slide only scrolls. */
  private pendingTouch: { id: number; x: number; y: number } | null = null;

  constructor(drawing: Drawing, private readonly opts: Sheet2DOptions = {}) {
    this.history = new History(drawing);
    this.lattice = latticeOf(drawing);
    this.side = opts.isoSide ?? DEFAULT_PROFILE;
    const { width: W, height: H } = drawing;
    this.root = svg('svg', {
      viewBox: `0 0 ${(W + 2 * MARGIN) * S} ${(H + 2 * MARGIN) * S}`,
      class: `drawing-sheet${drawing.lattice === 'iso' ? ' iso' : ''}`,
      role: 'application',
      'aria-label': t.sheet.label,
    });
    this.guidesLayer = svg('g', { class: 'guides', 'aria-hidden': 'true' });
    const grid = svg('g', { class: 'iso-grid', 'aria-hidden': 'true' });
    if (this.lattice.kind === 'iso') {
      // Faint lines along the three axes, node to node.
      for (const n of this.lattice.nodes(W, H))
        for (const dir of ['a', 'b', 'c'] as const) {
          const m: Node2 = [n[0] + ISO_STEP[dir][0], n[1] + ISO_STEP[dir][1]];
          if (!this.lattice.inSheet(W, H, m)) continue;
          const [x1, y1] = this.point(n);
          const [x2, y2] = this.point(m);
          grid.append(svg('line', { x1, y1, x2, y2 }));
        }
    }
    const dots = svg('g', { class: 'dots' });
    for (const n of this.lattice.nodes(W, H)) {
      const [cx, cy] = this.point(n);
      dots.append(svg('circle', { cx, cy, r: S * 0.055 }));
    }
    this.strokesLayer = svg('g', { class: 'strokes' });
    this.crossingsLayer = svg('g', { class: 'crossings', 'aria-hidden': 'true' });
    this.overlayLayer = svg('g', { class: 'overlay' });
    this.hoverLayer = svg('g', { class: 'hover' });
    this.previewLayer = svg('g', { class: 'preview' });
    this.root.append(grid, this.guidesLayer, dots, this.hoverLayer, this.strokesLayer, this.crossingsLayer, this.overlayLayer, this.previewLayer);

    this.undoBtn = h('button', { class: 'tool icon-only', type: 'button', title: `${t.common.undo} (Ctrl+Z)`, 'aria-label': t.common.undo, onclick: () => this.undo() }, '↶');
    this.redoBtn = h('button', { class: 'tool icon-only', type: 'button', title: `${t.common.redo} (Ctrl+Y)`, 'aria-label': t.common.redo, onclick: () => this.redo() }, '↷');
    const clearBtn = h('button', { class: 'tool danger', type: 'button', onclick: () => this.clearAll() }, t.sheet.clearAll);
    const lineIcon = (dashed: boolean) => {
      const icon = svg('svg', { class: 'line-icon', viewBox: '0 0 24 8', width: 24, height: 8, 'aria-hidden': 'true' });
      icon.append(svg('line', { x1: 2, y1: 4, x2: 22, y2: 4, ...(dashed ? { 'stroke-dasharray': '5 4' } : {}) }));
      return icon;
    };
    this.solidBtn = h('button', { class: 'tool seg-btn', type: 'button', title: t.sheet.solidTitle, onclick: () => this.setDashed(false) }, lineIcon(false), t.sheet.solid);
    this.dashedBtn = h('button', { class: 'tool seg-btn', type: 'button', title: t.sheet.dashedTitle, onclick: () => this.setDashed(true) }, lineIcon(true), t.sheet.dashed);
    this.eraseBtn = h('button', { class: 'tool', type: 'button', title: t.sheet.eraseTitle, onclick: () => this.setErasing(!this.erasing) }, eraserIcon(), t.common.erase);
    this.guidesToggle = h('input', { type: 'checkbox', checked: true });
    this.guidesToggle.addEventListener('change', () => this.drawGuides());
    this.scroller = h('div', { class: 'drawing-scroll' }, this.root);
    const host = h('div', { class: 'drawing-host' }, this.scroller);
    if (this.lattice.kind === 'iso') host.append(this.axesLegend());
    this.toast = new Toast(host);
    this.toolbarEnd = h('div', { class: 'tool-group push' });
    this.banner = h('div', { class: 'sheet-banner results-area', 'data-placeholder': t.grade.placeholder });
    this.element = h(
      'div',
      { class: 'sheet2d' },
      h(
        'div',
        { class: 'toolbar' },
        h('div', { class: 'tool-group' }, this.undoBtn, this.redoBtn, clearBtn),
        h('div', { class: 'tool-group segmented', role: 'group', 'aria-label': t.sheet.lineType }, this.solidBtn, this.dashedBtn),
        h('div', { class: 'tool-group' }, this.eraseBtn),
        this.toolbarEnd,
      ),
      this.banner,
      host,
      h(
        'div',
        { class: 'sheet-help' },
        h('span', {}, h('span', { class: 'help-mouse' }, t.sheet.help), h('span', { class: 'help-touch' }, t.sheet.helpTouch)),
        (this.panHint = h(
          'span',
          { class: 'pan-hint', hidden: true },
          h('span', { class: 'help-mouse' }, t.sheet.panHelp),
          h('span', { class: 'help-touch' }, t.sheet.panHelpTouch),
        )),
        this.lattice.kind === 'square'
          ? h('label', { class: 'check guides-check', title: t.sheet.guidesTitle }, this.guidesToggle, ' ', t.sheet.guides)
          : h('span', {}, t.sheet.isoCrossings),
      ),
    );

    this.root.addEventListener('pointermove', this.onPointerMove);
    this.root.addEventListener('pointerdown', this.onPointerDown);
    this.root.addEventListener('pointerleave', this.onPointerLeave);
    this.root.addEventListener('pointerup', this.onPointerUp);
    this.root.addEventListener('pointercancel', this.onPointerCancel);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    // No middle-click autoscroll: the middle button moves the sheet.
    this.root.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.resizeObserver = new ResizeObserver(() => this.fit());
    this.resizeObserver.observe(this.scroller);
    this.setDashed(false);
    this.redraw();
  }

  // ---------- public API ----------

  getDrawing(): Drawing {
    return this.history.current;
  }

  /** Read-only mode (e.g. while showing results). */
  setLocked(locked: boolean): void {
    this.locked = locked;
    if (locked) this.cancel();
    else this.updateCrossings();
    this.element.classList.toggle('locked', locked);
  }

  /** Layer for correction marks, drawn above the student's lines. */
  get overlay(): SVGGElement {
    return this.overlayLayer;
  }

  /** Coordinate helpers for overlays: sheet units to SVG user space. */
  readonly tx = (u: number): number => (u + MARGIN) * S;
  readonly ty = (v: number): number => (this.history.current.height + MARGIN - v) * S;

  /** SVG position of a lattice node. */
  readonly point = (n: Node2): [number, number] => {
    const [x, y] = this.lattice.toScreen(n);
    return [this.tx(x), this.ty(y)];
  };

  /**
   * Draws segments of this sheet's lattice. Isometric fine pieces are joined
   * into whole lines first (even dashes, fewer elements).
   */
  appendLines(parent: SVGElement, segs: Iterable<SegKey>, className: string): void {
    if (this.lattice.kind === 'square') {
      appendSegments(parent, segs, 0, 0, this.tx, this.ty, className);
      return;
    }
    for (const l of isoLines(segs)) {
      const [x1, y1] = this.point(fromFine(l.from));
      const [x2, y2] = this.point(fromFine(l.to));
      parent.append(svg('line', { class: className, x1, y1, x2, y2 }));
    }
  }

  undo(): void {
    this.cancel();
    if (this.history.undo()) this.changed();
  }

  redo(): void {
    this.cancel();
    if (this.history.redo()) this.changed();
  }

  /** True when the sheet does not fit at a comfortable size and scrolls. */
  get isScrollable(): boolean {
    return this.scrollable;
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.element.remove();
  }

  // ---------- internals ----------

  /**
   * Fills the area, unless that puts the nodes closer than MIN_NODE_PX: then
   * the sheet keeps that spacing and the area scrolls. Only the size of the
   * area (the window) matters, never the messages shown around it.
   */
  private fit(): void {
    const w = this.scroller.clientWidth;
    const hgt = this.scroller.clientHeight;
    if (!w || !hgt) return;
    const vb = this.root.viewBox.baseVal;
    const unitPx = Math.min(w / vb.width, hgt / vb.height) * S;
    const scrollable = unitPx < MIN_NODE_PX;
    if (scrollable === this.scrollable) return;
    this.scrollable = scrollable;
    this.scroller.classList.toggle('scrollable', scrollable);
    this.root.style.width = scrollable ? `${(vb.width / S) * MIN_NODE_PX}px` : '';
    this.root.style.height = scrollable ? `${(vb.height / S) * MIN_NODE_PX}px` : '';
    this.panHint.hidden = !scrollable;
    if (!scrollable) this.setSpaceHeld(false);
  }

  private setSpaceHeld(on: boolean): void {
    this.spaceHeld = on;
    this.scroller.classList.toggle('space', on);
  }

  /** Middle button, or left button with the space bar held: starts moving the sheet. */
  private startPan(e: PointerEvent): boolean {
    if (!this.scrollable || !(e.button === 1 || (e.button === 0 && this.spaceHeld))) return false;
    e.preventDefault();
    this.pan = { id: e.pointerId, x: e.clientX, y: e.clientY, left: this.scroller.scrollLeft, top: this.scroller.scrollTop };
    this.root.setPointerCapture?.(e.pointerId);
    this.scroller.classList.add('panning');
    return true;
  }

  private endPan(): void {
    this.pan = null;
    this.scroller.classList.remove('panning');
  }

  setDashed(dashed: boolean): void {
    if (this.erasing) this.setErasing(false);
    this.dashed = dashed;
    this.solidBtn.setAttribute('aria-pressed', String(!dashed));
    this.dashedBtn.setAttribute('aria-pressed', String(dashed));
    this.drawPreview();
  }

  private setErasing(on: boolean): void {
    this.erasing = on;
    this.eraseBtn.setAttribute('aria-pressed', String(on));
    this.root.classList.toggle('erasing', on);
    if (on) this.cancel();
    this.drawHover();
    this.drawPreview();
  }

  private clearAll(): void {
    if (this.locked || this.history.current.strokes.length === 0) return;
    if (!window.confirm(t.sheet.clearConfirm)) return;
    this.cancel();
    this.history.push(clearDrawing(this.history.current));
    this.changed();
  }

  private changed(): void {
    this.redraw();
    this.opts.onChange?.(this.history.current);
  }

  private cancel(): void {
    this.start = null;
    this.updateCrossings();
    this.drawPreview();
  }

  private redraw(): void {
    this.strokesLayer.replaceChildren();
    const lines = drawnLines(this.history.current);
    this.appendLines(this.strokesLayer, lines.solid, 'seg drawn');
    this.appendLines(this.strokesLayer, lines.dashed, 'seg drawn dashed');
    this.updateCrossings();
    this.drawGuides();
    this.undoBtn.disabled = !this.history.canUndo;
    this.redoBtn.disabled = !this.history.canRedo;
    this.drawHover();
    this.drawPreview();
  }

  /** Recomputes and shows the extra snapping points (they depend on the line being drawn). */
  private updateCrossings(): void {
    const square = this.lattice.kind === 'square';
    const actual = square ? [] : snapPoints(this.history.current);
    this.actualCrossings = new Set(actual.map((n) => n.join(',')));
    this.extraNodes = square || !this.start ? actual : snapPoints(this.history.current, this.start);
    this.crossingsLayer.replaceChildren();
    if (this.locked) return;
    for (const n of actual) {
      const [cx, cy] = this.point(n);
      this.crossingsLayer.append(svg('circle', { class: 'cross-node', cx, cy, r: S * 0.09 }));
    }
  }

  /**
   * Points where the line being drawn would cross a drawn line, shown only
   * near the pointer: all of them at once would clutter the sheet.
   */
  private drawNearbyCrossings(): void {
    if (!this.start || !this.raw) return;
    for (const n of this.extraNodes) {
      if (this.actualCrossings.has(n.join(','))) continue;
      const [x, y] = this.lattice.toScreen(n);
      if (Math.hypot(x - this.raw[0], y - this.raw[1]) > NEAR_CROSSING) continue;
      const [cx, cy] = this.point(n);
      this.previewLayer.append(svg('circle', { class: 'cross-node', cx, cy, r: S * 0.09 }));
    }
  }

  /** Small drawing of the line directions (width, depth, height, slope) in the corner of the isometric sheet. */
  private axesLegend(): HTMLElement {
    const L = 40;
    const ox = 120;
    const oy = 72;
    const box = svg('svg', { class: 'iso-axes-svg', viewBox: '0 0 240 104', width: 240, height: 104, 'aria-hidden': 'true' });
    const legend = h(
      'div',
      { class: 'iso-axes', role: 'img', 'aria-label': `${t.sheet.axes}: ${t.sheet.axisWidth}, ${t.sheet.axisDepth}, ${t.sheet.axisHeight}, ${t.sheet.axisSlope}` },
      box,
    );
    // Title: these are directions on the paper (an inclined edge seen edge-on may follow one of them too).
    const title = svg('text', { class: 'axes-title', x: 6, y: 14 });
    title.textContent = t.sheet.axes;
    box.append(title);
    // Wedge slopes (60°), below the axes.
    box.append(svg('line', { class: 'axis axis-slope', x1: 92, y1: 99, x2: 101, y2: 83.4 }));
    const slope = svg('text', { class: 'axis-label axis-slope', x: 108, y: 96, 'text-anchor': 'start' });
    slope.textContent = t.sheet.axisSlope;
    box.append(slope);
    for (const dir of ['a', 'b', 'c'] as const) {
      const axis = isoAxis(dir, this.side);
      const [dx, dy] = isoToScreen(ISO_STEP[dir][0], ISO_STEP[dir][1]);
      const x2 = ox + dx * L;
      const y2 = oy - dy * L;
      box.append(svg('line', { class: `axis axis-${axis}`, x1: ox, y1: oy, x2, y2 }));
      // Labels beyond the arrow tips: height above, the other two to each side.
      const label = svg('text', {
        class: `axis-label axis-${axis}`,
        x: dir === 'c' ? x2 : x2 + Math.sign(dx) * 5,
        y: dir === 'c' ? y2 - 6 : y2 + 4,
        'text-anchor': dir === 'c' ? 'middle' : dx > 0 ? 'start' : 'end',
      });
      label.textContent = axisName(axis);
      box.append(label);
    }
    return legend;
  }

  private drawGuides(): void {
    this.guidesLayer.replaceChildren();
    if (this.lattice.kind !== 'square' || !this.guidesToggle.checked) return;
    const { width: W, height: H } = this.history.current;
    const blocks = findBlocks(drawingSegments(this.history.current));
    const xs = new Set<number>();
    const ys = new Set<number>();
    for (const { box } of blocks) {
      const x0 = Math.max(box.minX - MIN_GAP, 0);
      const x1 = Math.min(box.maxX + MIN_GAP, W);
      const y0 = Math.max(box.minY - MIN_GAP, 0);
      const y1 = Math.min(box.maxY + MIN_GAP, H);
      this.guidesLayer.append(
        svg('rect', { class: 'guide-gap', x: this.tx(x0), y: this.ty(y1), width: (x1 - x0) * S, height: (y1 - y0) * S }),
      );
      xs.add(box.minX).add(box.maxX);
      ys.add(box.minY).add(box.maxY);
    }
    for (const x of xs) this.guidesLayer.append(svg('line', { class: 'guide', x1: this.tx(x), y1: this.ty(0), x2: this.tx(x), y2: this.ty(H) }));
    for (const y of ys) this.guidesLayer.append(svg('line', { class: 'guide', x1: this.tx(0), y1: this.ty(y), x2: this.tx(W), y2: this.ty(y) }));
  }

  private toUnits(e: PointerEvent): [number, number] {
    const pt = this.root.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = this.root.getScreenCTM();
    const p = ctm ? pt.matrixTransform(ctm.inverse()) : pt;
    return [p.x / S - MARGIN, this.history.current.height + MARGIN - p.y / S];
  }

  /** Stroke (all its unit segments) that a right click would delete. */
  private hoveredStroke(): SegKey[] {
    if (this.start || !this.raw || this.locked) return [];
    const d = this.history.current;
    const key = nearestSegment(drawingSegments(d), this.raw, this.hitDist, this.lattice);
    if (!key) return [];
    return strokeSegments(d.strokes[strokeIndexAt(d, key)], this.lattice);
  }

  private drawHover(): void {
    this.hoverLayer.replaceChildren();
    const segs = this.hoveredStroke();
    this.appendLines(this.hoverLayer, segs, 'seg hover');
    this.root.classList.toggle('over-line', segs.length > 0);
  }

  private drawPreview(): void {
    this.previewLayer.replaceChildren();
    if (this.locked || this.erasing) return;
    const c = this.cursor;
    this.drawNearbyCrossings();
    if (this.start) {
      const [sx, sy] = this.point(this.start);
      this.previewLayer.append(svg('circle', { class: 'start-node', cx: sx, cy: sy, r: S * 0.16 }));
    }
    if (this.start && c) {
      const problem = strokeProblem(this.history.current, this.start, c);
      if (problem !== 'zero-length') {
        const ok = problem === null;
        const [x1, y1] = this.point(this.start);
        const [x2, y2] = this.point(c);
        const dir = ok && this.lattice.kind === 'iso' ? isoStrokeDir(this.start, c) : null;
        const axisClass = dir ? ` axis-${isoAxis(dir, this.side)}` : '';
        this.previewLayer.append(svg('line', { class: `rubber ${ok ? 'ok' : 'bad'}${ok && this.dashed ? ' dashed' : ''}${axisClass}`, x1, y1, x2, y2 }));
        if (!ok) {
          // Cross at the cursor: invalid direction is not shown by colour alone.
          const r = S * 0.18;
          const [cx, cy] = this.point(c);
          this.previewLayer.append(
            svg('path', { class: 'bad-cross', d: `M${cx - r} ${cy - r} L${cx + r} ${cy + r} M${cx + r} ${cy - r} L${cx - r} ${cy + r}` }),
          );
          return;
        }
      }
    }
    if (c) {
      const [cx, cy] = this.point(c);
      this.previewLayer.append(svg('circle', { class: 'cursor-node', cx, cy, r: S * 0.14 }));
    }
  }

  /** Pointer reach for deleting lines: wider for a finger. */
  private updateHitDist(e: PointerEvent): void {
    if (e.pointerType !== 'touch') return void (this.hitDist = HIT_DIST);
    const pxPerUnit = (this.root.getScreenCTM()?.a ?? 1) * S;
    this.hitDist = Math.min(MAX_TOUCH_HIT, Math.max(HIT_DIST, TOUCH_HIT_PX / pxPerUnit));
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.pan && e.pointerId === this.pan.id) {
      this.scroller.scrollLeft = this.pan.left - (e.clientX - this.pan.x);
      this.scroller.scrollTop = this.pan.top - (e.clientY - this.pan.y);
      return;
    }
    const p = this.pendingTouch;
    if (p && p.id === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) > TAP_SLOP) this.pendingTouch = null;
    this.updateHitDist(e);
    this.raw = this.toUnits(e);
    this.cursor = snapToNode(this.history.current, this.raw[0], this.raw[1], this.extraNodes);
    this.drawHover();
    this.drawPreview();
  };

  private readonly onPointerLeave = (): void => {
    this.raw = null;
    this.cursor = null;
    this.drawHover();
    this.drawPreview();
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.startPan(e)) return;
    if (this.locked) return;
    if (e.pointerType === 'touch' && this.scrollable) {
      // Wait for the release: if the finger slides, the browser scrolls and cancels the pointer.
      this.pendingTouch = { id: e.pointerId, x: e.clientX, y: e.clientY };
      return;
    }
    this.press(e);
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.pan && e.pointerId === this.pan.id) return this.endPan();
    const p = this.pendingTouch;
    this.pendingTouch = null;
    if (p && p.id === e.pointerId && !this.locked && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= TAP_SLOP) this.press(e);
  };

  private readonly onPointerCancel = (e: PointerEvent): void => {
    if (this.pan && e.pointerId === this.pan.id) this.endPan();
    if (this.pendingTouch?.id === e.pointerId) this.pendingTouch = null;
  };

  /** A press on the sheet: draw, or delete a line. */
  private press(e: PointerEvent): void {
    this.updateHitDist(e);
    this.raw = this.toUnits(e);
    const node = snapToNode(this.history.current, this.raw[0], this.raw[1], this.extraNodes);
    this.cursor = node;
    if (e.button === 0 && !this.erasing) this.leftClick(node);
    else if (e.button === 0 || e.button === 2) this.rightClick();
  }

  private leftClick(node: Node2): void {
    if (!this.start) {
      this.start = node;
      this.updateCrossings();
      this.drawPreview();
      return;
    }
    const r = addStroke(this.history.current, this.start, node, this.dashed);
    if (!r.ok) {
      // Clicking the start node again ends the chain.
      if (r.problem === 'zero-length') this.cancel();
      else this.toast.show(this.lattice.kind === 'iso' ? t.sheet.invalidDirectionIso : t.sheet.invalidDirection);
      return;
    }
    if (r.changed) this.history.push(r.drawing);
    this.start = node;
    this.changed();
  }

  private rightClick(): void {
    if (this.start) {
      this.cancel();
      return;
    }
    const d = this.history.current;
    const key = this.raw && nearestSegment(drawingSegments(d), this.raw, this.hitDist, this.lattice);
    if (!key) return;
    const next = removeStrokeAt(d, key);
    if (!next) return;
    this.history.push(next);
    this.changed();
  }

  /** Space bar held with the pointer over a scrollable sheet: dragging moves the sheet. */
  private spaceForPan(e: KeyboardEvent): boolean {
    return e.key === ' ' && this.scrollable && this.raw !== null && !isTyping(e) && this.element.isConnected;
  }

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    if (e.key !== ' ' || !this.spaceHeld) return;
    e.preventDefault();
    this.setSpaceHeld(false);
  };

  private readonly onBlur = (): void => {
    this.setSpaceHeld(false);
    this.endPan();
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.spaceForPan(e)) {
      // Not a page scroll, nor a click on the focused button.
      e.preventDefault();
      if (!this.spaceHeld) this.setSpaceHeld(true);
      return;
    }
    if (isTyping(e) || !this.element.isConnected || this.locked) return;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (e.key === 'Escape') this.cancel();
    else if (!mod && !e.altKey && key === 'd') this.setDashed(this.erasing ? this.dashed : !this.dashed);
    else if (mod && key === 'z' && !e.shiftKey) {
      e.preventDefault();
      this.undo();
    } else if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) {
      e.preventDefault();
      this.redo();
    }
  };
}
