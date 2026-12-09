/**
 * Interactive drawing sheet (SVG). Chained drawing: a left click starts a
 * segment, the next left click closes it and starts the next one from there.
 * Right click / Esc cancels the segment in progress; right click on a line
 * deletes it.
 */
import {
  type Drawing,
  addStroke,
  clearDrawing,
  drawingSegments,
  nearestSegment,
  removeStrokeAt,
  snapToNode,
  strokeIndexAt,
  strokeProblem,
  strokeSegments,
} from '../../core/drawing';
import { History } from '../../core/history';
import type { Node2, SegKey } from '../../core/segments';
import { es } from '../../i18n/es';
import { h, isTyping, svg } from '../dom';
import { Toast } from '../toast';
import { appendSegments } from '../viewSheet';

export interface Sheet2DOptions {
  onChange?: (d: Drawing) => void;
}

/** Pixels per unit in SVG user space (the SVG is scaled to fit). */
export const SHEET_UNIT = 40;
const S = SHEET_UNIT;
const MARGIN = 0.6;
/** Max distance (units) from the pointer to a line for right-click deletion. */
const HIT_DIST = 0.3;

export class Sheet2D {
  readonly element: HTMLDivElement;
  /** Right-hand side of the toolbar, for screen-specific buttons. */
  readonly toolbarEnd: HTMLDivElement;
  /** Area between the toolbar and the sheet (results, messages). */
  readonly banner: HTMLDivElement;
  private readonly root: SVGSVGElement;
  private readonly strokesLayer: SVGGElement;
  private readonly overlayLayer: SVGGElement;
  private readonly hoverLayer: SVGGElement;
  private readonly previewLayer: SVGGElement;
  private readonly history: History<Drawing>;
  private readonly toast: Toast;
  private readonly undoBtn: HTMLButtonElement;
  private readonly redoBtn: HTMLButtonElement;
  private start: Node2 | null = null;
  private cursor: Node2 | null = null;
  private raw: [number, number] | null = null;
  private locked = false;

  constructor(drawing: Drawing, private readonly opts: Sheet2DOptions = {}) {
    this.history = new History(drawing);
    const { width: W, height: H } = drawing;
    this.root = svg('svg', {
      viewBox: `0 0 ${(W + 2 * MARGIN) * S} ${(H + 2 * MARGIN) * S}`,
      class: 'drawing-sheet',
      role: 'application',
      'aria-label': es.sheet.label,
    });
    const dots = svg('g', { class: 'dots' });
    for (let v = 0; v <= H; v++)
      for (let u = 0; u <= W; u++) dots.append(svg('circle', { cx: this.tx(u), cy: this.ty(v), r: S * 0.055 }));
    this.strokesLayer = svg('g', { class: 'strokes' });
    this.overlayLayer = svg('g', { class: 'overlay' });
    this.hoverLayer = svg('g', { class: 'hover' });
    this.previewLayer = svg('g', { class: 'preview' });
    this.root.append(dots, this.hoverLayer, this.strokesLayer, this.overlayLayer, this.previewLayer);

    this.undoBtn = h('button', { class: 'tool icon-only', type: 'button', title: `${es.common.undo} (Ctrl+Z)`, 'aria-label': es.common.undo, onclick: () => this.undo() }, '↶');
    this.redoBtn = h('button', { class: 'tool icon-only', type: 'button', title: `${es.common.redo} (Ctrl+Y)`, 'aria-label': es.common.redo, onclick: () => this.redo() }, '↷');
    const clearBtn = h('button', { class: 'tool danger', type: 'button', onclick: () => this.clearAll() }, es.sheet.clearAll);
    const host = h('div', { class: 'drawing-host' }, this.root);
    this.toast = new Toast(host);
    this.toolbarEnd = h('div', { class: 'tool-group push' });
    this.banner = h('div', { class: 'sheet-banner' });
    this.element = h(
      'div',
      { class: 'sheet2d' },
      h('div', { class: 'toolbar' }, h('div', { class: 'tool-group' }, this.undoBtn, this.redoBtn, clearBtn), this.toolbarEnd),
      this.banner,
      host,
      h('div', { class: 'sheet-help' }, es.sheet.help),
    );

    this.root.addEventListener('pointermove', this.onPointerMove);
    this.root.addEventListener('pointerdown', this.onPointerDown);
    this.root.addEventListener('pointerleave', this.onPointerLeave);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', this.onKeyDown);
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
    this.element.classList.toggle('locked', locked);
  }

  /** Layer for correction marks, drawn above the student's lines. */
  get overlay(): SVGGElement {
    return this.overlayLayer;
  }

  /** Coordinate helpers for overlays. */
  readonly tx = (u: number): number => (u + MARGIN) * S;
  readonly ty = (v: number): number => (this.history.current.height + MARGIN - v) * S;

  undo(): void {
    this.cancel();
    if (this.history.undo()) this.changed();
  }

  redo(): void {
    this.cancel();
    if (this.history.redo()) this.changed();
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.element.remove();
  }

  // ---------- internals ----------

  private clearAll(): void {
    if (this.locked || this.history.current.strokes.length === 0) return;
    if (!window.confirm(es.sheet.clearConfirm)) return;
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
    this.drawPreview();
  }

  private redraw(): void {
    this.strokesLayer.replaceChildren();
    appendSegments(this.strokesLayer, drawingSegments(this.history.current), 0, 0, this.tx, this.ty, 'seg drawn');
    this.undoBtn.disabled = !this.history.canUndo;
    this.redoBtn.disabled = !this.history.canRedo;
    this.drawHover();
    this.drawPreview();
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
    const key = nearestSegment(drawingSegments(d), this.raw, HIT_DIST);
    if (!key) return [];
    return strokeSegments(d.strokes[strokeIndexAt(d, key)]);
  }

  private drawHover(): void {
    this.hoverLayer.replaceChildren();
    const segs = this.hoveredStroke();
    appendSegments(this.hoverLayer, segs, 0, 0, this.tx, this.ty, 'seg hover');
    this.root.classList.toggle('over-line', segs.length > 0);
  }

  private drawPreview(): void {
    this.previewLayer.replaceChildren();
    if (this.locked) return;
    const c = this.cursor;
    if (this.start) {
      this.previewLayer.append(svg('circle', { class: 'start-node', cx: this.tx(this.start[0]), cy: this.ty(this.start[1]), r: S * 0.16 }));
    }
    if (this.start && c) {
      const problem = strokeProblem(this.history.current, this.start, c);
      if (problem !== 'zero-length') {
        const ok = problem === null;
        this.previewLayer.append(
          svg('line', { class: ok ? 'rubber ok' : 'rubber bad', x1: this.tx(this.start[0]), y1: this.ty(this.start[1]), x2: this.tx(c[0]), y2: this.ty(c[1]) }),
        );
        if (!ok) {
          // Cross at the cursor: invalid direction is not shown by colour alone.
          const r = S * 0.18;
          const cx = this.tx(c[0]);
          const cy = this.ty(c[1]);
          this.previewLayer.append(
            svg('path', { class: 'bad-cross', d: `M${cx - r} ${cy - r} L${cx + r} ${cy + r} M${cx + r} ${cy - r} L${cx - r} ${cy + r}` }),
          );
          return;
        }
      }
    }
    if (c) this.previewLayer.append(svg('circle', { class: 'cursor-node', cx: this.tx(c[0]), cy: this.ty(c[1]), r: S * 0.14 }));
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    this.raw = this.toUnits(e);
    this.cursor = snapToNode(this.history.current, this.raw[0], this.raw[1]);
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
    if (this.locked) return;
    this.raw = this.toUnits(e);
    const node = snapToNode(this.history.current, this.raw[0], this.raw[1]);
    this.cursor = node;
    if (e.button === 0) this.leftClick(node);
    else if (e.button === 2) this.rightClick();
  };

  private leftClick(node: Node2): void {
    if (!this.start) {
      this.start = node;
      this.drawPreview();
      return;
    }
    const r = addStroke(this.history.current, this.start, node);
    if (!r.ok) {
      // Clicking the start node again ends the chain.
      if (r.problem === 'zero-length') this.cancel();
      else this.toast.show(es.sheet.invalidDirection);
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
    const key = this.raw && nearestSegment(drawingSegments(d), this.raw, HIT_DIST);
    if (!key) return;
    const next = removeStrokeAt(d, key);
    if (!next) return;
    this.history.push(next);
    this.changed();
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (isTyping(e) || !this.element.isConnected || this.locked) return;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (e.key === 'Escape') this.cancel();
    else if (mod && key === 'z' && !e.shiftKey) {
      e.preventDefault();
      this.undo();
    } else if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) {
      e.preventDefault();
      this.redo();
    }
  };
}
