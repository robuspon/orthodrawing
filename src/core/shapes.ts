/**
 * Shape catalogue. Every shape is a convex polyhedron inside the unit cell
 * [0,1]^3, described as an intersection of half-spaces (n·p <= c).
 * Faces, vertices and boundary contact areas are derived automatically, so a
 * new shape (vertical-cut wedge, corner cut...) only needs its planes.
 */

export type Vec3 = readonly [number, number, number];

export const Shape = {
  Empty: 0,
  Cube: 1,
  /** Wedge whose ramp rises towards +x (solid: z <= x). */
  WedgeXPos: 2,
  /** Wedge whose ramp rises towards -x (solid: z <= 1 - x). */
  WedgeXNeg: 3,
  /** Wedge whose ramp rises towards +y (solid: z <= y). */
  WedgeYPos: 4,
  /** Wedge whose ramp rises towards -y (solid: z <= 1 - y). */
  WedgeYNeg: 5,
} as const;

export type ShapeId = (typeof Shape)[keyof typeof Shape];
export type SolidShapeId = Exclude<ShapeId, 0>;

/** Half-space n·p <= c, with |n| = 1 (outward normal). */
export interface Plane {
  readonly n: Vec3;
  readonly c: number;
}

export interface Face {
  readonly plane: Plane;
  /** Polygon vertices, counter-clockwise when seen from outside. */
  readonly vertices: Vec3[];
  readonly area: number;
}

/** Axis directions of the six cell boundary faces. */
export type AxisDir = 'x+' | 'x-' | 'y+' | 'y-' | 'z+' | 'z-';
export const AXIS_DIRS: readonly AxisDir[] = ['x+', 'x-', 'y+', 'y-', 'z+', 'z-'];

export interface ShapeDef {
  readonly id: SolidShapeId;
  readonly key: string;
  /** Only the planes that support an actual face. */
  readonly planes: Plane[];
  readonly faces: Face[];
  readonly vertices: Vec3[];
  /** Area (0..1) of the shape's face lying on each cell boundary. */
  readonly boundaryArea: Record<AxisDir, number>;
  /** True for shapes with an inclined face (nothing may be stacked on them). */
  readonly isWedge: boolean;
}

const EPS = 1e-9;

export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a: Vec3): Vec3 => scale(a, 1 / Math.hypot(a[0], a[1], a[2]));

function plane(n: Vec3, c: number): Plane {
  const len = Math.hypot(n[0], n[1], n[2]);
  return { n: scale(n, 1 / len), c: c / len };
}

const BOX_PLANES: Plane[] = [
  plane([1, 0, 0], 1),
  plane([-1, 0, 0], 0),
  plane([0, 1, 0], 1),
  plane([0, -1, 0], 0),
  plane([0, 0, 1], 1),
  plane([0, 0, -1], 0),
];

const AXIS_NORMALS: Record<AxisDir, Vec3> = {
  'x+': [1, 0, 0],
  'x-': [-1, 0, 0],
  'y+': [0, 1, 0],
  'y-': [0, -1, 0],
  'z+': [0, 0, 1],
  'z-': [0, 0, -1],
};

export function axisNormal(d: AxisDir): Vec3 {
  return AXIS_NORMALS[d];
}

function det3(a: Vec3, b: Vec3, c: Vec3): number {
  return dot(a, cross(b, c));
}

/** Intersection point of three planes, or null if they are not independent. */
function intersect3(p: Plane, q: Plane, r: Plane): Vec3 | null {
  const d = det3(p.n, q.n, r.n);
  if (Math.abs(d) < EPS) return null;
  // Cramer: x = (c1 (n2×n3) + c2 (n3×n1) + c3 (n1×n2)) / det
  const v = add(add(scale(cross(q.n, r.n), p.c), scale(cross(r.n, p.n), q.c)), scale(cross(p.n, q.n), r.c));
  return scale(v, 1 / d);
}

function polygonArea(vertices: Vec3[], n: Vec3): number {
  let acc: Vec3 = [0, 0, 0];
  for (let i = 0; i < vertices.length; i++) {
    acc = add(acc, cross(vertices[i], vertices[(i + 1) % vertices.length]));
  }
  return Math.abs(dot(acc, n)) / 2;
}

function buildShape(id: SolidShapeId, key: string, extra: Plane[]): ShapeDef {
  const all = [...BOX_PLANES, ...extra];
  const inside = (p: Vec3) => all.every((pl) => dot(pl.n, p) <= pl.c + 1e-7);

  const vertices: Vec3[] = [];
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++)
      for (let k = j + 1; k < all.length; k++) {
        const p = intersect3(all[i], all[j], all[k]);
        if (!p || !inside(p)) continue;
        const r: Vec3 = [round(p[0]), round(p[1]), round(p[2])];
        if (!vertices.some((v) => v[0] === r[0] && v[1] === r[1] && v[2] === r[2])) vertices.push(r);
      }

  const faces: Face[] = [];
  for (const pl of all) {
    const on = vertices.filter((v) => Math.abs(dot(pl.n, v) - pl.c) < 1e-7);
    if (on.length < 3) continue;
    if (faces.some((f) => dot(f.plane.n, pl.n) > 1 - 1e-9)) continue;
    const centroid = scale(on.reduce<Vec3>((a, v) => add(a, v), [0, 0, 0]), 1 / on.length);
    const u = norm(sub(on[0], centroid));
    const w = cross(pl.n, u);
    const sorted = [...on].sort((a, b) => {
      const da = sub(a, centroid);
      const db = sub(b, centroid);
      return Math.atan2(dot(da, w), dot(da, u)) - Math.atan2(dot(db, w), dot(db, u));
    });
    faces.push({ plane: pl, vertices: sorted, area: polygonArea(sorted, pl.n) });
  }

  const boundaryArea = {} as Record<AxisDir, number>;
  for (const d of AXIS_DIRS) {
    const n = AXIS_NORMALS[d];
    const f = faces.find((fc) => dot(fc.plane.n, n) > 1 - 1e-9);
    boundaryArea[d] = f ? round(f.area) : 0;
  }

  return { id, key, planes: faces.map((f) => f.plane), faces, vertices, boundaryArea, isWedge: extra.length > 0 };
}

function round(x: number): number {
  const r = Math.round(x * 1e6) / 1e6;
  return r === 0 ? 0 : r; // avoid -0
}

export const SHAPES: Record<SolidShapeId, ShapeDef> = {
  1: buildShape(1, 'cube', []),
  2: buildShape(2, 'wedge+x', [plane([-1, 0, 1], 0)]),
  3: buildShape(3, 'wedge-x', [plane([1, 0, 1], 1)]),
  4: buildShape(4, 'wedge+y', [plane([0, -1, 1], 0)]),
  5: buildShape(5, 'wedge-y', [plane([0, 1, 1], 1)]),
};

export function isSolidShape(id: number): id is SolidShapeId {
  return id in SHAPES;
}

export function getShape(id: SolidShapeId): ShapeDef {
  return SHAPES[id];
}

/** True if a local point (cell coordinates in [0,1]^3) lies strictly inside the shape. */
export function shapeContains(shape: ShapeDef, p: Vec3): boolean {
  return shape.planes.every((pl) => dot(pl.n, p) < pl.c - 1e-12);
}

export interface RayHit {
  t: number;
  normal: Vec3;
}

/**
 * Ray / convex polyhedron intersection (Cyrus-Beck). Returns the entry point
 * parameter and the normal of the entry face, or null if the ray misses.
 */
export function intersectShape(shape: ShapeDef, o: Vec3, d: Vec3): RayHit | null {
  let tEnter = -Infinity;
  let tExit = Infinity;
  let nEnter: Vec3 | null = null;
  for (const pl of shape.planes) {
    const den = dot(pl.n, d);
    const num = pl.c - dot(pl.n, o);
    if (Math.abs(den) < 1e-12) {
      if (num < 0) return null;
      continue;
    }
    const t = num / den;
    if (den < 0) {
      if (t > tEnter) {
        tEnter = t;
        nEnter = pl.n;
      }
    } else if (t < tExit) {
      tExit = t;
    }
  }
  if (nEnter && tEnter < tExit - 1e-9 && tExit > 0) return { t: tEnter, normal: nEnter };
  return null;
}

/** Wedge orientation helpers for the editor (R key rotates counter-clockwise seen from above). */
export const WEDGES: readonly SolidShapeId[] = [Shape.WedgeXPos, Shape.WedgeYPos, Shape.WedgeXNeg, Shape.WedgeYNeg];

export function rotateWedge(id: SolidShapeId): SolidShapeId {
  const i = WEDGES.indexOf(id);
  return i < 0 ? id : WEDGES[(i + 1) % WEDGES.length];
}
