/**
 * Expected views, normalized to start at (0,0), plus "typical mistake"
 * variants used only for diagnosis (the other profile than the one asked
 * for, rotated or flipped plan).
 */
import type { Piece } from '../piece';
import { type NodeMap, type SegSet, bbox, mapSegments, setsEqual, translate } from '../segments';
import { DEFAULT_PROFILE, type ProfileSide, type Projection, type ViewKind, computeView, featureEdges, otherSide } from '../views';

export interface ViewShape {
  visible: SegSet;
  hidden: SegSet;
  width: number;
  height: number;
}

export type Variant = 'plain' | 'other-profile' | 'plan-rot90' | 'plan-rot180' | 'plan-rot270' | 'plan-flip-v' | 'plan-flip-h';

export interface ShapeOption {
  variant: Variant;
  shape: ViewShape;
}

export type ExpectedViews = Record<ViewKind, ShapeOption[]>;

/** Normalizes a view so that its visible edges' bounding box starts at (0,0). */
export function normalizeView(visible: SegSet, hidden: SegSet): ViewShape {
  const b = bbox(visible);
  if (!b) return { visible: new Set(), hidden: new Set(), width: 0, height: 0 };
  return {
    visible: translate(visible, -b.minX, -b.minY),
    hidden: translate(hidden, -b.minX, -b.minY),
    width: b.maxX - b.minX,
    height: b.maxY - b.minY,
  };
}

function transformShape(s: ViewShape, f: NodeMap, swap: boolean): ViewShape {
  return {
    visible: mapSegments(s.visible, f),
    hidden: mapSegments(s.hidden, f),
    width: swap ? s.height : s.width,
    height: swap ? s.width : s.height,
  };
}

/** Plan variants: rotations and flips of the normalized plan. */
function planVariants(s: ViewShape): ShapeOption[] {
  const { width: w, height: h } = s;
  return [
    { variant: 'plan-rot90', shape: transformShape(s, ([x, y]) => [h - y, x], true) },
    { variant: 'plan-rot180', shape: transformShape(s, ([x, y]) => [w - x, h - y], false) },
    { variant: 'plan-rot270', shape: transformShape(s, ([x, y]) => [y, w - x], true) },
    { variant: 'plan-flip-v', shape: transformShape(s, ([x, y]) => [x, h - y], false) },
    { variant: 'plan-flip-h', shape: transformShape(s, ([x, y]) => [w - x, y], false) },
  ];
}

/** Keeps the first of each group of options with identical visible edges (plain wins). */
function dedupe(options: ShapeOption[]): ShapeOption[] {
  const out: ShapeOption[] = [];
  for (const o of options) if (!out.some((p) => setsEqual(p.shape.visible, o.shape.visible))) out.push(o);
  return out;
}

export function expectedViews(p: Piece, side: ProfileSide = DEFAULT_PROFILE): ExpectedViews {
  const edges = featureEdges(p);
  const shape = (kind: Projection) => {
    const v = computeView(p, kind, edges);
    return normalizeView(v.visible, v.hidden);
  };
  const front = shape('front');
  const top = shape('top');
  return {
    front: [{ variant: 'plain', shape: front }],
    top: dedupe([{ variant: 'plain', shape: top }, ...planVariants(top)]),
    profile: dedupe([{ variant: 'plain', shape: shape(side) }, { variant: 'other-profile', shape: shape(otherSide(side)) }]),
  };
}
