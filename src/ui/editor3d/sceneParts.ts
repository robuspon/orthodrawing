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

/** Arrow on the floor, in front of the grid, pointing to where the front view looks (+y), with a label. */
export function buildFrontArrow(nx: number, label: string): THREE.Group {
  const group = new THREE.Group();
  const color = 0xc2410c;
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
  ctx.fillStyle = '#c2410c';
  ctx.font = 'bold 96px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const text = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 0.65),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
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
