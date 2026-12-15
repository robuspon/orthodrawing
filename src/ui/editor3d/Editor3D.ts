/**
 * Interactive 3D voxel editor / viewer (Three.js).
 * Left click adds the selected shape next to the hovered face, right click
 * removes a cell, dragging orbits the camera. On touch screens there is no
 * right click: the Erase tool makes a tap remove the touched cell, and a tap
 * only counts while a single finger is down (two fingers zoom and pan).
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import type { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { adjacentCell, faceAcceptsPlacement, placeShape, placementProblem, removeShape, type PlacementProblem } from '../../core/editRules';
import { History } from '../../core/history';
import { type Cell, type Piece, clonePiece, countFilled, createPiece } from '../../core/piece';
import { type AxisDir, type SolidShapeId, Shape, WEDGES, rotateWedge } from '../../core/shapes';
import type { RotationMode } from '../../core/share/exercise';
import { DEFAULT_PROFILE, type ProfileSide } from '../../core/views';
import { MAX_ELEVATION, MIN_ELEVATION, allowedAzimuth, wrapAngle } from './orbitLimits';
import { t } from '../../i18n';
import { eraserIcon, h, isTyping } from '../dom';
import { Toast } from '../toast';
import {
  type CellUserData,
  buildContainer,
  buildEdgeLines,
  buildFloor,
  buildFrontArrow,
  setFrontArrowState,
  buildPieceMeshes,
  disposeObject,
  edgeMaterial,
  isCachedGeometry,
  pieceMaterial,
  shapeGeometry,
  updateContainerWalls,
} from './sceneParts';

export interface Editor3DOptions {
  editable: boolean;
  /** Draw a light grey box (with unit grids) around the grid so its size can be counted. */
  container?: boolean;
  /** How the user may turn the camera (default: freely). See orbitLimits.ts. */
  rotation?: RotationMode;
  /** Profile the exercise asks for: the initial view shows the front and that side. */
  profileSide?: ProfileSide;
  onChange?: (piece: Piece) => void;
}

/**
 * Direction from the target to the camera in the initial (isometric) view:
 * from the front and above, on the side of the profile asked for (front-left
 * for the left profile, front-right for the right one).
 */
function homeDirFor(side: ProfileSide): THREE.Vector3 {
  return new THREE.Vector3(side === 'left' ? -1 : 1, -1.15, 0.95).normalize();
}

/** Key and fill light positions for the left profile; mirrored in x for the right one. */
const KEY_LIGHT = new THREE.Vector3(-3, -5, 6);
const FILL_LIGHT = new THREE.Vector3(5, 2, 3);

const CLICK_TOLERANCE_PX = 5;
/** A finger moves more than a mouse during a tap. */
const TAP_TOLERANCE_PX = 12;

const tolerance = (e: PointerEvent): number => (e.pointerType === 'touch' ? TAP_TOLERANCE_PX : CLICK_TOLERANCE_PX);

/** Read at call time, so it follows the active language. */
function problemText(problem: PlacementProblem): string {
  const texts: Record<PlacementProblem, string> = {
    'out-of-bounds': t.editor.outOfBounds,
    occupied: t.editor.occupied,
    'on-wedge': t.editor.onWedge,
    'wedge-under-object': t.editor.wedgeUnderObject,
  };
  return texts[problem];
}

type HoverTarget =
  | { kind: 'none' }
  | { kind: 'blocked'; message: string }
  | { kind: 'place'; cell: Cell; problem: PlacementProblem | null }
  | { kind: 'erase'; cell: Cell; shape: SolidShapeId };

export class Editor3D {
  readonly element: HTMLDivElement;
  private readonly viewport: HTMLDivElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.OrthographicCamera;
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly toast: Toast;
  private readonly history: History<Piece>;
  private readonly material = pieceMaterial();
  private readonly lineMaterial: LineMaterial = edgeMaterial();
  private readonly resizeObserver: ResizeObserver;
  /** Shown while the camera is away from the initial view. */
  private readonly resetBtn: HTMLButtonElement;

  private pieceGroup = new THREE.Group();
  private edgeLines: LineSegments2 | null = null;
  private floorGroup = new THREE.Group();
  private floorPlane: THREE.Mesh | null = null;
  private container: THREE.Group | null = null;
  private arrowGroup = new THREE.Group();
  private preview: THREE.Mesh;
  private previewMaterial: THREE.MeshBasicMaterial;

  private shapeKind: 'cube' | 'wedge' = 'cube';
  private wedge: SolidShapeId = Shape.WedgeXPos;
  private hover: HoverTarget = { kind: 'none' };
  /** Erase tool: a click or tap removes the cell instead of adding one. */
  private erasing = false;
  private down: { x: number; y: number; button: number } | null = null;
  /** Pointers (fingers) down on the canvas: a gesture with two of them is never a tap. */
  private readonly pointersDown = new Set<number>();
  private renderQueued = false;
  /** requestAnimationFrame id of a camera animation (intro swing or reset); 0 when none. */
  private animFrame = 0;
  /** True while the intro swing runs: it does not count as leaving the initial view. */
  private swinging = false;
  /** True while captureIso renders: the capture is the initial view even though it zooms in a little. */
  private capturing = false;
  /** Whether the camera is away from the initial view (then the front arrow is grey and clickable). */
  private away = false;
  private side: ProfileSide;
  private readonly rotation: RotationMode;
  /** Limited rotation, during a drag: azimuth the user is dragging to, and azimuth shown. */
  private wantedAz: number | null = null;
  private shownAz = 0;
  private limitNoticeShown = false;
  private homeDir: THREE.Vector3;
  private readonly keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
  private readonly fillLight = new THREE.DirectionalLight(0xffffff, 0.5);
  private arrowHover = false;
  /** Pointer-down position for clicks on the front arrow. */
  private arrowDown: { x: number; y: number } | null = null;
  private disposed = false;
  private toolbarRefs: { cube?: HTMLButtonElement; wedge?: HTMLButtonElement; erase?: HTMLButtonElement; orient: Map<SolidShapeId, HTMLButtonElement>; undo?: HTMLButtonElement; redo?: HTMLButtonElement } = { orient: new Map() };

  constructor(piece: Piece, private readonly opts: Editor3DOptions) {
    this.history = new History(clonePiece(piece));
    this.side = opts.profileSide ?? DEFAULT_PROFILE;
    this.rotation = opts.rotation ?? 'free';
    this.homeDir = homeDirFor(this.side);

    this.viewport = h('div', { class: 'viewport' });
    this.element = h('div', { class: 'editor3d' });
    if (opts.editable) this.element.append(this.buildToolbar());
    this.element.append(this.viewport);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0xf8fafc);
    const canvas = this.renderer.domElement;
    canvas.setAttribute('aria-label', opts.editable ? t.editor.canvasLabel : t.editor.viewerLabel);
    canvas.setAttribute('role', 'img');
    this.resetBtn = h(
      'button',
      { class: 'reset-view', type: 'button', hidden: true, title: t.editor.resetViewTitle, onclick: () => this.resetView() },
      '⟲ ',
      t.editor.resetView,
    );
    this.viewport.append(canvas, this.resetBtn);
    // Below the canvas on small screens (see styles.css), so it does not cover the piece.
    if (opts.editable)
      this.element.append(
        h('div', { class: 'editor-help' }, h('span', { class: 'help-mouse' }, t.editor.help), h('span', { class: 'help-touch' }, t.editor.helpTouch)),
      );
    else {
      this.element.classList.add('viewer');
      const hint = (mouse: string, touch: string) => [h('span', { class: 'help-mouse' }, mouse), h('span', { class: 'help-touch' }, touch)];
      this.viewport.append(
        this.rotation === 'none'
          ? h('div', { class: 'orbit-hint', 'aria-hidden': 'true' }, ...hint(t.editor.noRotateHint, t.editor.noRotateHintTouch))
          : h('div', { class: 'orbit-hint', 'aria-hidden': 'true' }, h('span', { class: 'orbit-icon' }, '⟲'), ' ', ...hint(t.editor.orbitHint, t.editor.orbitHintTouch)),
      );
    }
    this.toast = new Toast(this.viewport);

    this.camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 200);
    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = false;
    this.controls.zoomToCursor = true;
    if (this.rotation === 'none') this.controls.enableRotate = false;
    if (this.rotation === 'limited') {
      // Polar angle is measured from the vertical.
      this.controls.minPolarAngle = Math.PI / 2 - MAX_ELEVATION;
      this.controls.maxPolarAngle = Math.PI / 2 - MIN_ELEVATION;
    }
    this.controls.addEventListener('change', () => {
      if (this.wantedAz !== null) this.limitAzimuth();
      this.requestRender();
    });
    this.controls.addEventListener('start', () => {
      this.animFrame = 0;
      this.swinging = false;
      this.element.classList.add('orbited');
      if (this.rotation === 'limited') {
        this.shownAz = this.azimuth();
        this.wantedAz = this.shownAz;
      }
    });
    this.controls.addEventListener('end', () => {
      this.wantedAz = null;
    });

    const hemi = new THREE.HemisphereLight(0xffffff, 0x8892a0, 1.6);
    hemi.position.set(0, 0, 1);
    this.placeLights();
    this.scene.add(hemi, this.keyLight, this.fillLight, this.floorGroup, this.arrowGroup, this.pieceGroup);

    this.previewMaterial = new THREE.MeshBasicMaterial({ color: 0x2563eb, transparent: true, opacity: 0.4, depthWrite: false });
    this.preview = new THREE.Mesh(shapeGeometry(Shape.Cube), this.previewMaterial);
    this.preview.visible = false;
    this.preview.renderOrder = 2;
    this.scene.add(this.preview);

    this.rebuildGrid();
    this.rebuildPiece();

    if (opts.editable) {
      canvas.addEventListener('pointerdown', this.onPointerDown);
      canvas.addEventListener('pointerup', this.onPointerUp);
      canvas.addEventListener('pointermove', this.onPointerMove);
      canvas.addEventListener('pointerleave', this.onPointerLeave);
      window.addEventListener('keydown', this.onKeyDown);
    }
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    // Capture phase: runs before the tap handlers, so they already see a second finger.
    canvas.addEventListener('pointerdown', this.trackPointerDown, true);
    canvas.addEventListener('pointerup', this.trackPointerUp);
    canvas.addEventListener('pointercancel', this.trackPointerUp);
    canvas.addEventListener('pointerdown', this.onArrowPointerDown);
    canvas.addEventListener('pointerup', this.onArrowPointerUp);
    canvas.addEventListener('pointermove', this.onArrowPointerMove);
    canvas.addEventListener('pointerleave', this.onArrowPointerLeave);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.viewport);
    this.setHomeView();
    this.updateToolbar();
    if (!opts.editable && this.rotation !== 'none') this.swing();
  }

  // ---------- public API ----------

  getPiece(): Piece {
    return clonePiece(this.history.current);
  }

  /** Replaces the piece (e.g. after changing the grid size). */
  setPiece(piece: Piece, resetHistory = true): void {
    const prev = this.history.current;
    const sizeChanged = prev.nx !== piece.nx || prev.ny !== piece.ny || prev.nz !== piece.nz;
    if (resetHistory) this.history.reset(clonePiece(piece));
    else this.history.push(clonePiece(piece));
    if (sizeChanged) {
      this.rebuildGrid();
      this.setHomeView();
    }
    this.afterChange();
  }

  undo(): void {
    if (this.history.undo()) this.afterChange();
  }

  redo(): void {
    if (this.history.redo()) this.afterChange();
  }

  clear(): void {
    const p = this.history.current;
    if (countFilled(p) === 0) return;
    if (!window.confirm(t.editor.clearConfirm)) return;
    this.history.push(createPiece(p.nx, p.ny, p.nz));
    this.afterChange();
  }

  /** Puts the camera in the initial isometric view, with the front arrow in front. */
  private setHomeView(): void {
    if (this.animFrame) {
      cancelAnimationFrame(this.animFrame);
      this.animFrame = 0;
    }
    this.swinging = false;
    const p = this.history.current;
    const target = homeTarget(p);
    this.controls.target.copy(target);
    this.camera.position.copy(target).addScaledVector(this.homeDir, 50);
    this.camera.zoom = 1;
    this.updateFrustum();
    this.controls.update();
    this.requestRender();
  }

  /** JPEG data URL of the isometric view (for the PDF). Restores the current camera. */
  captureIso(width = 900, height = 700): string {
    const saved = { pos: this.camera.position.clone(), target: this.controls.target.clone(), zoom: this.camera.zoom };
    const size = this.renderer.getSize(new THREE.Vector2());
    this.preview.visible = false;
    this.renderer.setSize(width, height, false);
    this.lineMaterial.resolution.set(width, height);
    this.setHomeView();
    this.camera.zoom = 1.25;
    this.updateFrustum(width / height);
    this.capturing = true;
    this.renderNow();
    this.capturing = false;
    const url = this.renderer.domElement.toDataURL('image/jpeg', 0.9);
    this.renderer.setSize(size.x, size.y, false);
    this.camera.position.copy(saved.pos);
    this.controls.target.copy(saved.target);
    this.camera.zoom = saved.zoom;
    this.resize();
    this.controls.update();
    return url;
  }

  /**
   * Short back-and-forth turn around the vertical axis when a piece is shown
   * read-only, so it is obvious that it can be rotated. Stops as soon as the
   * user drags; skipped with "reduce motion".
   */
  private swing(): void {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const DELAY = 500;
    const DURATION = 2200;
    // Limited rotation: small enough to stay out of the dead zones around the axes.
    const AMPLITUDE = THREE.MathUtils.degToRad(this.rotation === 'limited' ? 15 : 35);
    const target = this.controls.target.clone();
    const base = this.camera.position.clone().sub(target);
    const t0 = performance.now() + DELAY;
    const step = (now: number) => {
      if (this.disposed || this.animFrame === 0) return;
      const t = Math.min(Math.max((now - t0) / DURATION, 0), 1);
      this.swinging = t < 1;
      const angle = AMPLITUDE * Math.sin(2 * Math.PI * t) * Math.sin(Math.PI * t);
      const offset = base.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), angle);
      this.camera.position.copy(target).add(offset);
      this.controls.update();
      this.requestRender();
      this.animFrame = t < 1 ? requestAnimationFrame(step) : 0;
    };
    this.swinging = true;
    this.animFrame = requestAnimationFrame(step);
  }

  /**
   * Changes the profile the initial view looks at. If the camera is in the
   * initial view, it turns to the new one; otherwise it stays where it is.
   */
  setProfileSide(side: ProfileSide): void {
    if (side === this.side) return;
    this.side = side;
    this.homeDir = homeDirFor(side);
    this.placeLights();
    if (this.away) this.requestRender();
    else this.resetView();
  }

  /** Camera azimuth around the vertical axis (0 = looking from +x). */
  private azimuth(): number {
    const off = this.camera.position.clone().sub(this.controls.target);
    return Math.atan2(off.y, off.x);
  }

  /**
   * Limited rotation: follows the drag in `wantedAz` and moves the camera to
   * the nearest allowed azimuth (see orbitLimits.ts).
   */
  private limitAzimuth(): void {
    const az = this.azimuth();
    const delta = wrapAngle(az - this.shownAz);
    if (Math.abs(delta) < 1e-9) return;
    this.wantedAz = (this.wantedAz ?? az) + delta;
    const shown = allowedAzimuth(this.wantedAz);
    if (Math.abs(wrapAngle(shown - az)) > 1e-9) {
      const off = this.camera.position.clone().sub(this.controls.target);
      off.applyAxisAngle(new THREE.Vector3(0, 0, 1), wrapAngle(shown - az));
      this.camera.position.copy(this.controls.target).add(off);
      this.camera.lookAt(this.controls.target);
      if (!this.limitNoticeShown) {
        this.limitNoticeShown = true;
        this.toast.show(t.editor.rotationLimited, 4000);
      }
    }
    this.shownAz = shown;
  }

  /** The key light comes from the side of the initial view, so the profile face is well lit. */
  private placeLights(): void {
    const mirror = this.side === 'left' ? 1 : -1;
    this.keyLight.position.set(KEY_LIGHT.x * mirror, KEY_LIGHT.y, KEY_LIGHT.z);
    this.fillLight.position.set(FILL_LIGHT.x * mirror, FILL_LIGHT.y, FILL_LIGHT.z);
  }

  /** Animated return to the initial isometric view, so the turn back can be followed. */
  resetView(): void {
    if (this.animFrame) cancelAnimationFrame(this.animFrame);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const from = { dir: this.camera.position.clone().sub(this.controls.target).normalize(), target: this.controls.target.clone(), zoom: this.camera.zoom };
    this.setHomeView();
    if (reduce) return;
    const to = { dir: this.camera.position.clone().sub(this.controls.target).normalize(), target: this.controls.target.clone(), zoom: this.camera.zoom };
    const dist = this.camera.position.distanceTo(this.controls.target);
    const angles = (d: THREE.Vector3) => ({ az: Math.atan2(d.y, d.x), el: Math.asin(THREE.MathUtils.clamp(d.z, -1, 1)) });
    const a0 = angles(from.dir);
    const a1 = angles(to.dir);
    let dAz = a1.az - a0.az;
    if (dAz > Math.PI) dAz -= 2 * Math.PI;
    if (dAz < -Math.PI) dAz += 2 * Math.PI;
    const DURATION = 700;
    const t0 = performance.now();
    const step = (now: number) => {
      if (this.disposed || this.animFrame === 0) return;
      const t = Math.min((now - t0) / DURATION, 1);
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      // Turn around the vertical axis (shortest way) and tilt, like a turntable.
      const az = a0.az + dAz * e;
      const el = a0.el + (a1.el - a0.el) * e;
      const dir = new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el));
      this.controls.target.lerpVectors(from.target, to.target, e);
      this.camera.position.copy(this.controls.target).addScaledVector(dir, dist);
      this.camera.zoom = from.zoom + (to.zoom - from.zoom) * e;
      this.camera.updateProjectionMatrix();
      this.controls.update();
      this.requestRender();
      this.animFrame = t < 1 ? requestAnimationFrame(step) : 0;
    };
    this.animFrame = requestAnimationFrame(step);
  }

  dispose(): void {
    this.disposed = true;
    if (this.animFrame) cancelAnimationFrame(this.animFrame);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    this.controls.dispose();
    this.renderer.domElement.style.cursor = '';
    disposeObject(this.pieceGroup, isCachedGeometry);
    disposeObject(this.floorGroup);
    disposeObject(this.arrowGroup);
    this.edgeLines?.geometry.dispose();
    this.material.dispose();
    this.lineMaterial.dispose();
    this.previewMaterial.dispose();
    this.renderer.dispose();
    this.element.remove();
  }

  // ---------- scene ----------

  private rebuildGrid(): void {
    const p = this.history.current;
    disposeObject(this.floorGroup);
    disposeObject(this.arrowGroup);
    this.floorGroup.clear();
    this.arrowGroup.clear();
    const floor = buildFloor(p.nx, p.ny);
    this.floorPlane = floor.plane;
    this.floorGroup.add(floor.group);
    this.container = this.opts.container ? buildContainer(p.nx, p.ny, p.nz) : null;
    if (this.container) this.floorGroup.add(this.container);
    this.arrowGroup.add(buildFrontArrow(p.nx, t.editor.frontLabel));
    this.arrowHover = false;
    setFrontArrowState(this.arrowGroup, this.away ? 'away' : 'home');
  }

  private rebuildPiece(): void {
    const p = this.history.current;
    this.pieceGroup.clear();
    if (this.edgeLines) {
      this.scene.remove(this.edgeLines);
      this.edgeLines.geometry.dispose();
    }
    this.pieceGroup.add(buildPieceMeshes(p, this.material));
    this.edgeLines = buildEdgeLines(p, this.lineMaterial);
    if (this.edgeLines) this.scene.add(this.edgeLines);
  }

  private afterChange(): void {
    this.rebuildPiece();
    this.hover = { kind: 'none' };
    this.preview.visible = false;
    this.updateToolbar();
    this.requestRender();
    this.opts.onChange?.(this.getPiece());
  }

  private updateFrustum(aspect?: number): void {
    const p = this.history.current;
    const rect = this.viewport.getBoundingClientRect();
    const a = aspect ?? (rect.width > 0 && rect.height > 0 ? rect.width / rect.height : 1.3);
    const extent = Math.max(p.nx, p.ny, p.nz) * 0.8 + 1.7;
    const halfH = a >= 1 ? extent : extent / a;
    const halfW = halfH * a;
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  private resize(): void {
    if (this.disposed) return;
    const rect = this.viewport.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    this.renderer.setSize(rect.width, rect.height, false);
    this.lineMaterial.resolution.set(rect.width, rect.height);
    this.updateFrustum();
    this.requestRender();
  }

  private renderNow(): void {
    this.updateAway();
    if (this.container) updateContainerWalls(this.container, this.camera.getWorldDirection(new THREE.Vector3()));
    this.renderer.render(this.scene, this.camera);
  }

  /** Compares the camera with the initial view and updates the reset button and the front arrow. */
  private updateAway(): void {
    const p = this.history.current;
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    const away =
      !this.swinging &&
      !this.capturing &&
      (dir.angleTo(this.homeDir) > 0.01 ||
        this.controls.target.distanceTo(homeTarget(p)) > 0.01 ||
        Math.abs(this.camera.zoom - 1) > 0.01);
    if (away === this.away) return;
    this.away = away;
    this.resetBtn.hidden = !away;
    if (!away) this.setArrowHover(false);
    setFrontArrowState(this.arrowGroup, away ? (this.arrowHover ? 'hover' : 'away') : 'home');
  }

  private setArrowHover(on: boolean): void {
    if (on === this.arrowHover) return;
    this.arrowHover = on;
    const canvas = this.renderer.domElement;
    canvas.title = on ? t.editor.arrowResetTitle : '';
    canvas.classList.toggle('arrow-hover', on);
    setFrontArrowState(this.arrowGroup, this.away ? (on ? 'hover' : 'away') : 'home');
    this.requestRender();
  }

  /** True when the pointer is over the front arrow (and not over the piece in front of it). */
  private overArrow(e: PointerEvent): boolean {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const targets: THREE.Object3D[] = [this.pieceGroup, this.arrowGroup];
    if (this.floorPlane) targets.push(this.floorPlane);
    const hit = this.raycaster.intersectObjects(targets, true)[0];
    let o: THREE.Object3D | null = hit?.object ?? null;
    while (o && o !== this.arrowGroup) o = o.parent;
    return o === this.arrowGroup;
  }

  private arrowClickPending(e: PointerEvent): boolean {
    return this.arrowDown !== null && this.overArrow(e);
  }

  private readonly onArrowPointerMove = (e: PointerEvent): void => {
    this.setArrowHover(this.away && e.buttons === 0 && this.overArrow(e));
  };

  private readonly onArrowPointerLeave = (): void => {
    this.setArrowHover(false);
  };

  private readonly trackPointerDown = (e: PointerEvent): void => {
    this.pointersDown.add(e.pointerId);
  };

  /** Registered after onPointerUp, which still sees this finger as down. */
  private readonly trackPointerUp = (e: PointerEvent): void => {
    this.pointersDown.delete(e.pointerId);
  };

  private readonly onArrowPointerDown = (e: PointerEvent): void => {
    if (this.pointersDown.size > 1) return void (this.arrowDown = null);
    this.arrowDown = e.button === 0 && this.away && this.overArrow(e) ? { x: e.clientX, y: e.clientY } : null;
  };

  private readonly onArrowPointerUp = (e: PointerEvent): void => {
    const d = this.arrowDown;
    this.arrowDown = null;
    if (!d || e.button !== 0 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > tolerance(e)) return;
    if (!this.overArrow(e)) return;
    this.setArrowHover(false);
    this.resetView();
  };

  private requestRender(): void {
    if (this.renderQueued || this.disposed) return;
    this.renderQueued = true;
    requestAnimationFrame(() => {
      this.renderQueued = false;
      if (!this.disposed) this.renderNow();
    });
  }

  // ---------- picking ----------

  private selectedShape(): SolidShapeId {
    return this.shapeKind === 'cube' ? Shape.Cube : this.wedge;
  }

  private pick(e: PointerEvent): THREE.Intersection | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const targets: THREE.Object3D[] = [this.pieceGroup];
    if (this.floorPlane) targets.push(this.floorPlane);
    const hits = this.raycaster.intersectObjects(targets, true);
    return hits[0] ?? null;
  }

  private hoverTarget(hit: THREE.Intersection | null): HoverTarget {
    if (!hit) return { kind: 'none' };
    if (this.erasing) {
      if (hit.object.userData.floor) return { kind: 'none' };
      const data = hit.object.userData as CellUserData;
      return { kind: 'erase', cell: data.cell, shape: data.shape };
    }
    const p = this.history.current;
    let cell: Cell;
    if (hit.object.userData.floor) {
      cell = [Math.floor(hit.point.x), Math.floor(hit.point.y), 0];
      cell = [Math.min(Math.max(cell[0], 0), p.nx - 1), Math.min(Math.max(cell[1], 0), p.ny - 1), 0];
    } else {
      const data = hit.object.userData as CellUserData;
      const dir = axisDirOf(hit.face?.normal);
      if (!dir || !faceAcceptsPlacement(data.shape, dir)) return { kind: 'blocked', message: t.editor.partialFace };
      cell = adjacentCell(data.cell, dir);
    }
    return { kind: 'place', cell, problem: placementProblem(p, cell, this.selectedShape()) };
  }

  private showHover(): void {
    const t = this.hover;
    if (t.kind === 'place' && t.problem !== 'out-of-bounds') {
      this.preview.geometry = shapeGeometry(this.selectedShape());
      this.preview.position.set(t.cell[0], t.cell[1], t.cell[2]);
      this.preview.scale.setScalar(1);
      this.previewMaterial.color.set(t.problem ? 0xdc2626 : 0x2563eb);
      this.previewMaterial.opacity = t.problem ? 0.3 : 0.4;
      this.preview.visible = true;
      this.renderer.domElement.style.cursor = t.problem ? 'not-allowed' : 'pointer';
    } else if (t.kind === 'erase') {
      // Red shell slightly larger than the cell, so it shows over the piece.
      this.preview.geometry = shapeGeometry(t.shape);
      this.preview.position.set(t.cell[0] - 0.02, t.cell[1] - 0.02, t.cell[2] - 0.02);
      this.preview.scale.setScalar(1.04);
      this.previewMaterial.color.set(0xdc2626);
      this.previewMaterial.opacity = 0.45;
      this.preview.visible = true;
      this.renderer.domElement.style.cursor = 'pointer';
    } else {
      this.preview.visible = false;
      this.renderer.domElement.style.cursor = t.kind === 'none' ? '' : 'not-allowed';
    }
    this.requestRender();
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (e.buttons !== 0) {
      if (this.preview.visible) {
        this.preview.visible = false;
        this.requestRender();
      }
      return;
    }
    if (this.away && this.overArrow(e)) {
      this.hover = { kind: 'none' };
      this.preview.visible = false;
      this.renderer.domElement.style.cursor = '';
      this.requestRender();
      return;
    }
    this.hover = this.hoverTarget(this.pick(e));
    this.showHover();
  };

  private readonly onPointerLeave = (): void => {
    this.hover = { kind: 'none' };
    this.showHover();
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    // A second finger turns the gesture into a zoom or pan: no tap at all.
    this.down = this.pointersDown.size > 1 ? null : { x: e.clientX, y: e.clientY, button: e.button };
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    const d = this.down;
    this.down = null;
    if (!d || d.button !== e.button || this.pointersDown.size > 1) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > tolerance(e)) return;
    // A click on the front arrow returns to the initial view (handled by onArrowPointerUp).
    if (d.button === 0 && this.arrowClickPending(e)) return;
    if (e.button === 0 && !this.erasing) this.handleAdd(e);
    else if (e.button === 0 || e.button === 2) this.handleRemove(e);
    // A finger does not hover: do not leave the preview where it lifted.
    if (e.pointerType === 'touch') this.onPointerLeave();
  };

  private handleAdd(e: PointerEvent): void {
    const target = this.hoverTarget(this.pick(e));
    // A click on empty space next to the piece usually means trying to place in the air.
    if (target.kind === 'none') return void (countFilled(this.history.current) > 0 && this.toast.show(t.editor.airHint));
    if (target.kind === 'blocked') return this.toast.show(target.message);
    if (target.kind !== 'place') return;
    if (target.problem) return this.toast.show(problemText(target.problem));
    const next = placeShape(this.history.current, target.cell, this.selectedShape());
    if (!next) return;
    this.history.push(next);
    this.afterChange();
    this.hover = this.hoverTarget(this.pick(e));
    this.showHover();
  }

  private handleRemove(e: PointerEvent): void {
    const hit = this.pick(e);
    if (!hit || hit.object.userData.floor) return;
    const next = removeShape(this.history.current, (hit.object.userData as CellUserData).cell);
    if (!next) return;
    this.history.push(next);
    this.afterChange();
    this.hover = this.hoverTarget(this.pick(e));
    this.showHover();
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (isTyping(e) || !this.element.isConnected) return;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && key === 'z' && !e.shiftKey) {
      e.preventDefault();
      this.undo();
    } else if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) {
      e.preventDefault();
      this.redo();
    } else if (!mod && key === 'r') {
      this.erasing = false;
      this.shapeKind = 'wedge';
      this.wedge = rotateWedge(this.wedge);
      this.updateToolbar();
      this.showHoverForSelection();
    }
  };

  private showHoverForSelection(): void {
    if (this.hover.kind === 'place') {
      this.hover = { ...this.hover, problem: placementProblem(this.history.current, this.hover.cell, this.selectedShape()) };
    }
    this.showHover();
  }

  // ---------- toolbar ----------

  private buildToolbar(): HTMLElement {
    const r = this.toolbarRefs;
    r.cube = h('button', { class: 'tool', type: 'button', onclick: () => this.selectKind('cube') }, shapeIcon('cube'), t.editor.cube);
    r.wedge = h('button', { class: 'tool', type: 'button', onclick: () => this.selectKind('wedge') }, shapeIcon('wedge'), t.editor.wedge);
    const orientLabels: Record<number, [string, string]> = {
      [Shape.WedgeXPos]: ['→', t.editor.orientRight],
      [Shape.WedgeXNeg]: ['←', t.editor.orientLeft],
      [Shape.WedgeYPos]: ['↑', t.editor.orientBack],
      [Shape.WedgeYNeg]: ['↓', t.editor.orientFront],
    };
    const orient = h('div', { class: 'orient', role: 'group', 'aria-label': t.editor.orientation });
    for (const id of WEDGES) {
      const [arrow, text] = orientLabels[id];
      const b = h(
        'button',
        { class: 'tool small', type: 'button', title: `${t.editor.orientation} ${text} (${t.editor.rotateHint})`, 'aria-label': `${t.editor.orientation} ${text}`, onclick: () => { this.erasing = false; this.shapeKind = 'wedge'; this.wedge = id; this.updateToolbar(); this.showHoverForSelection(); } },
        arrow,
      );
      r.orient.set(id, b);
      orient.append(b);
    }
    r.undo = h('button', { class: 'tool icon-only', type: 'button', title: `${t.common.undo} (Ctrl+Z)`, 'aria-label': t.common.undo, onclick: () => this.undo() }, '↶');
    r.redo = h('button', { class: 'tool icon-only', type: 'button', title: `${t.common.redo} (Ctrl+Y)`, 'aria-label': t.common.redo, onclick: () => this.redo() }, '↷');
    r.erase = h('button', { class: 'tool', type: 'button', title: t.editor.eraseTitle, onclick: () => this.setErasing(!this.erasing) }, eraserIcon(), t.common.erase);
    const clear = h('button', { class: 'tool danger', type: 'button', onclick: () => this.clear() }, t.editor.clear);
    return h(
      'div',
      { class: 'toolbar' },
      h('div', { class: 'tool-group', role: 'group', 'aria-label': t.editor.piece }, r.cube, r.wedge, r.erase),
      h('div', { class: 'tool-group' }, h('span', { class: 'tool-label' }, t.editor.orientation), orient),
      h('div', { class: 'tool-group push' }, r.undo, r.redo, clear),
    );
  }

  private setErasing(on: boolean): void {
    this.erasing = on;
    this.hover = { kind: 'none' };
    this.updateToolbar();
    this.showHover();
  }

  private selectKind(kind: 'cube' | 'wedge'): void {
    this.erasing = false;
    this.shapeKind = kind;
    this.updateToolbar();
    this.showHoverForSelection();
  }

  private updateToolbar(): void {
    const r = this.toolbarRefs;
    if (!r.cube) return;
    const adding = !this.erasing;
    r.cube.setAttribute('aria-pressed', String(adding && this.shapeKind === 'cube'));
    r.wedge!.setAttribute('aria-pressed', String(adding && this.shapeKind === 'wedge'));
    r.erase!.setAttribute('aria-pressed', String(this.erasing));
    for (const [id, b] of r.orient) {
      b.setAttribute('aria-pressed', String(adding && this.shapeKind === 'wedge' && this.wedge === id));
      b.classList.toggle('dim', !adding || this.shapeKind !== 'wedge');
    }
    r.undo!.disabled = !this.history.canUndo;
    r.redo!.disabled = !this.history.canRedo;
  }

}

/** Point the camera looks at in the initial view: the grid centre, a little low so the arrow fits. */
function homeTarget(p: Piece): THREE.Vector3 {
  return new THREE.Vector3(p.nx / 2, p.ny / 2, p.nz / 2 - 0.3);
}

function axisDirOf(n: THREE.Vector3 | undefined): AxisDir | null {
  if (!n) return null;
  const t = 1 - 1e-4;
  if (n.x > t) return 'x+';
  if (n.x < -t) return 'x-';
  if (n.y > t) return 'y+';
  if (n.y < -t) return 'y-';
  if (n.z > t) return 'z+';
  if (n.z < -t) return 'z-';
  return null;
}

function shapeIcon(kind: 'cube' | 'wedge'): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'icon');
  s.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute(
    'd',
    kind === 'cube'
      ? 'M4 8 L12 4 L20 8 L20 17 L12 21 L4 17 Z M4 8 L12 12 L20 8 M12 12 L12 21'
      : 'M4 17 L12 21 L20 17 L20 8 Z M12 21 L12 12 L20 8 M4 17 L12 12',
  );
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.6');
  path.setAttribute('stroke-linejoin', 'round');
  s.append(path);
  return s;
}
