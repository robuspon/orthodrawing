/** Three.js builders for the editor scene. World coordinates = piece coordinates (z up). */
import * as THREE from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { type Piece, forEachFilled } from '../../core/piece';
import { type SolidShapeId, getShape } from '../../core/shapes';
import { featureEdges } from '../../core/views';

const geometryCache = new Map<SolidShapeId, THREE.BufferGeometry>();

/** Flat-shaded geometry of a shape in its unit cell (fan-triangulated faces). */
export function shapeGeometry(id: SolidShapeId): THREE.BufferGeometry {
  let g = geometryCache.get(id);
  if (g) return g;
  const pos: number[] = [];
  for (const f of getShape(id).faces) {
    const v = f.vertices;
    for (let i = 1; i + 1 < v.length; i++) pos.push(...v[0], ...v[i], ...v[i + 1]);
  }
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  geometryCache.set(id, g);
  return g;
}

export const PIECE_COLOR = 0xc9dcf2;

export function pieceMaterial(): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({
    color: PIECE_COLOR,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
}

export interface CellUserData {
  cell: [number, number, number];
  shape: SolidShapeId;
}

/** One mesh per filled cell (max 216), each carrying its cell in userData. */
export function buildPieceMeshes(p: Piece, material: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  forEachFilled(p, (x, y, z, s) => {
    const m = new THREE.Mesh(shapeGeometry(s), material);
    m.position.set(x, y, z);
    m.userData = { cell: [x, y, z], shape: s } satisfies CellUserData;
    group.add(m);
  });
  return group;
}

/** Thick black lines along the 3D feature edges of the piece. */
export function buildEdgeLines(p: Piece, material: LineMaterial): LineSegments2 | null {
  const edges = featureEdges(p);
  if (!edges.length) return null;
  const pos: number[] = [];
  for (const e of edges) pos.push(...e.a, ...e.b);
  const g = new LineSegmentsGeometry();
  g.setPositions(pos);
  return new LineSegments2(g, material);
}

export function edgeMaterial(): LineMaterial {
  return new LineMaterial({ color: 0x111111, linewidth: 2.4, worldUnits: false });
}

/** Floor: light plane (also used for picking) + grid lines. */
export function buildFloor(nx: number, ny: number): { group: THREE.Group; plane: THREE.Mesh } {
  const group = new THREE.Group();
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(nx, ny),
    new THREE.MeshBasicMaterial({ color: 0xe8edf3, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }),
  );
  plane.position.set(nx / 2, ny / 2, 0);
  plane.userData = { floor: true };
  group.add(plane);

  const pts: number[] = [];
  for (let x = 0; x <= nx; x++) pts.push(x, 0, 0, x, ny, 0);
  for (let y = 0; y <= ny; y++) pts.push(0, y, 0, nx, y, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9aa6b5 })));
  return { group, plane };
}

/** Wall of the container: axis it is perpendicular to and which side of the box it is on. */
export interface ContainerWall {
  axis: 0 | 1 | 2;
  high: boolean;
}

/**
 * Light grey box around an nx × ny × nz piece so its size can be counted:
 * outline edges (always shown) plus one unit-grid wall per side except the floor,
 * which already has its own grid. Walls carry ContainerWall in userData so the
 * editor can show only those behind the piece.
 */
export function buildContainer(nx: number, ny: number, nz: number): THREE.Group {
  const group = new THREE.Group();
  const n = [nx, ny, nz];
  const lines = (pts: number[], color: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color }));
  };
  const fill = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });

  for (const axis of [0, 1, 2] as const) {
    const [a, b] = [0, 1, 2].filter((i) => i !== axis);
    for (const high of [false, true]) {
      if (axis === 2 && !high) continue;
      const c = high ? n[axis] : 0;
      const at = (u: number, v: number) => {
        const p = [0, 0, 0];
        p[axis] = c;
        p[a] = u;
        p[b] = v;
        return p;
      };
      const pts: number[] = [];
      for (let u = 1; u < n[a]; u++) pts.push(...at(u, 0), ...at(u, n[b]));
      for (let v = 1; v < n[b]; v++) pts.push(...at(0, v), ...at(n[a], v));
      const wall = new THREE.Group();
      if (pts.length) wall.add(lines(pts, 0xb8c2ce));
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(n[a], n[b]), fill);
      // PlaneGeometry lies in its local XY plane: map local x → axis a, local y → axis b.
      const ea = new THREE.Vector3().setComponent(a, 1);
      const eb = new THREE.Vector3().setComponent(b, 1);
      plane.matrixAutoUpdate = false;
      plane.matrix.makeBasis(ea, eb, new THREE.Vector3().crossVectors(ea, eb));
      plane.matrix.setPosition(new THREE.Vector3(...at(n[a] / 2, n[b] / 2)));
      wall.add(plane);
      wall.userData = { axis, high } satisfies ContainerWall;
      group.add(wall);
    }
  }

  const outline: number[] = [];
  for (const axis of [0, 1, 2]) {
    const [a, b] = [0, 1, 2].filter((i) => i !== axis);
    for (const ca of [0, n[a]])
      for (const cb of [0, n[b]]) {
        const p = [0, 0, 0];
        p[a] = ca;
        p[b] = cb;
        const q = [...p];
        q[axis] = n[axis];
        outline.push(...p, ...q);
      }
  }
  group.add(lines(outline, 0xa3adba));
  return group;
}

/** Shows only the container walls that lie behind the piece for a camera looking along `viewDir`. */
export function updateContainerWalls(container: THREE.Object3D, viewDir: THREE.Vector3): void {
  const d = [viewDir.x, viewDir.y, viewDir.z];
  for (const child of container.children) {
    const w = child.userData as Partial<ContainerWall>;
    if (w.axis === undefined) continue;
    // The far wall on an axis is the high side when the camera looks towards +axis.
    child.visible = w.high ? d[w.axis] > 0.05 : d[w.axis] < -0.05;
  }
}

/** How the front arrow looks: in the initial view, away from it (click to go back), or hovered while away. */
export type FrontArrowState = 'home' | 'away' | 'hover';

const FRONT_ARROW_COLORS: Record<FrontArrowState, number> = {
  home: 0xc2410c,
  away: 0x94a3b8,
  hover: 0x2563eb,
};

/** Recolours the arrow and its label (the label texture is white, tinted by the material colour). */
export function setFrontArrowState(group: THREE.Object3D, state: FrontArrowState): void {
  group.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
    if (mat?.color) mat.color.setHex(FRONT_ARROW_COLORS[state]);
  });
}

/** Arrow on the floor, in front of the grid, pointing to where the front view looks (+y), with a label. */
export function buildFrontArrow(nx: number, label: string): THREE.Group {
  const group = new THREE.Group();
  const color = FRONT_ARROW_COLORS.home;
  const s = new THREE.Shape();
  const w = 0.18; // half shaft width
  const hw = 0.45; // half head width
  s.moveTo(-w, -1.7);
  s.lineTo(w, -1.7);
  s.lineTo(w, -0.85);
  s.lineTo(hw, -0.85);
  s.lineTo(0, -0.3);
  s.lineTo(-hw, -0.85);
  s.lineTo(-w, -0.85);
  s.closePath();
  const arrow = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  arrow.position.set(nx / 2, 0, 0.002);
  group.add(arrow);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  // Shrink long labels (other languages) to fit the canvas.
  let size = 96;
  do ctx.font = `bold ${size}px system-ui, sans-serif`;
  while (ctx.measureText(label).width > 490 && (size -= 4) > 40);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const text = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 0.65),
    new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
  );
  text.position.set(nx / 2, -2.15, 0.003);
  group.add(text);
  return group;
}

export function disposeObject(obj: THREE.Object3D, keepGeometry: (g: THREE.BufferGeometry) => boolean = () => false): void {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !keepGeometry(m.geometry)) m.geometry.dispose();
    const mat = (m as { material?: THREE.Material | THREE.Material[] }).material;
    if (mat && !Array.isArray(mat) && (mat as THREE.MeshBasicMaterial).map) (mat as THREE.MeshBasicMaterial).map!.dispose();
  });
}

export function isCachedGeometry(g: THREE.BufferGeometry): boolean {
  for (const c of geometryCache.values()) if (c === g) return true;
  return false;
}
