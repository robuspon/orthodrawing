/**
 * Grading of the "3D to views" exercise.
 *
 * 1. The drawing is split into blocks (see blocks.ts).
 * 2. For every expected view (and its typical-mistake variants) and every
 *    block, candidate translations are voted by pairing same-direction
 *    segments; the best few become options.
 * 3. All combinations of one option (or none) per view are evaluated, with
 *    non-overlapping view windows. The winner minimises, in order: wrong
 *    segments (extra + missing) plus a penalty for each doubtful assignment
 *    that goes against the position of its block (see roles.ts), placement
 *    issues, and variants used. A block that matches a view exactly is never
 *    penalized, so a well-drawn view in the wrong place is still recognised
 *    (and its placement reported). Ties between identical views (e.g. three
 *    squares) are thus resolved by the European layout.
 * 4. Extra segments are attributed to the nearest view in their block, or
 *    reported as stray lines. Segments on hidden edges are never extra.
 * 5. For a view not found, if a block sits where that view goes, the grade
 *    says which other view it looks like, or how far it is from the view
 *    (see PositionHint), so the student is not told "not found".
 *
 * Line types: visible edges must be solid. When hidden edges are graded they
 * must be drawn too, dashed; otherwise they are optional and any line type on
 * them is accepted. A line of the wrong type on an edge counts as one error.
 */
import type { DrawnLines } from '../drawing';
import { type BBox, type Node2, type SegKey, type SegSet, parseSeg, segEndpoints, translate } from '../segments';
import { DEFAULT_PROFILE, type ProfileSide, VIEW_KINDS, type ViewKind } from '../views';
import { type Block, findBlocks } from './blocks';
import type { ExpectedViews, ShapeOption, Variant } from './expected';
import { type PlacementResult, checkPlacement } from './placement';
import { type BlockPos, type BlockRole, blockRoles } from './roles';

export interface ViewGrade {
  kind: ViewKind;
  found: boolean;
  /** 'plain' unless the drawing matches a typical mistake (diagnosis). */
  variant: Variant;
  correct: boolean;
  /** Where the expected view sits on the sheet (bounding box of its visible edges). */
  window: BBox | null;
  offset: Node2 | null;
  /** Drawn segments that should not be there (sheet coordinates). */
  extra: SegKey[];
  /** Visible edges of the expected view that were not drawn (sheet coordinates). */
  missing: SegKey[];
  /** Hidden edges that were not drawn (only when hidden edges are graded). */
  missingHidden: SegKey[];
  /** Drawn on an edge, but with the wrong line type (solid ↔ dashed). */
  wrongStyle: SegKey[];
  /** Drawn segments on hidden edges when those are not graded (not penalized). */
  hiddenDrawn: SegKey[];
}

export interface GradeOptions {
  /** Hidden edges must be drawn, dashed. */
  gradeHidden?: boolean;
  /** Profile asked for (left by default); placement depends on it. */
  profileSide?: ProfileSide;
}

/**
 * About a view that was not found, when a block sits where it goes:
 * the block looks like another view (looksLike), or it is compared with
 * the expected view at its best position (missing and extra lines).
 */
export interface PositionHint {
  pos: BlockPos;
  looksLike: ViewKind | null;
  missing: number;
  extra: number;
  /** The segments of that block. */
  segs: SegKey[];
}

export interface ToViewsGrade {
  views: Record<ViewKind, ViewGrade>;
  /** Hints for views not found (see PositionHint). */
  hints: Partial<Record<ViewKind, PositionHint>>;
  /** Extra lines that do not belong to any view. */
  stray: SegKey[];
  placement: PlacementResult;
  gradeHidden: boolean;
  profileSide: ProfileSide;
  allCorrect: boolean;
}

interface Option {
  kind: ViewKind;
  opt: ShapeOption;
  block: number;
  offset: Node2;
  placed: SegSet;
  placedHidden: SegSet;
  window: BBox;
  matched: number;
  /** The block is exactly this view: every edge drawn, nothing else in the block. */
  exact: boolean;
}

const TRANSLATIONS_PER_BLOCK = 3;
const OPTIONS_PER_VIEW = 8;
/** A view is only "found" in a block if at least this share of its edges is drawn there. */
const MIN_MATCH_SHARE = 0.4;
/**
 * Cost, in wrong segments, of a doubtful assignment (block not matched
 * exactly) that contradicts the position of the block.
 */
const POSITION_PENALTY = 4;

function countIn(a: Iterable<SegKey>, b: ReadonlySet<SegKey>): number {
  let n = 0;
  for (const k of a) if (b.has(k)) n++;
  return n;
}

/** Candidate translations of a shape onto a block, by voting on same-direction pairs. */
export function voteTranslations(shape: SegSet, block: SegKey[], limit = TRANSLATIONS_PER_BLOCK): Node2[] {
  const byDir = new Map<string, Array<[number, number]>>();
  for (const k of shape) {
    const s = parseSeg(k);
    if (!byDir.has(s.dir)) byDir.set(s.dir, []);
    byDir.get(s.dir)!.push([s.x, s.y]);
  }
  const votes = new Map<string, number>();
  for (const k of block) {
    const s = parseSeg(k);
    for (const [x, y] of byDir.get(s.dir) ?? []) {
      const key = `${s.x - x},${s.y - y}`;
      votes.set(key, (votes.get(key) ?? 0) + 1);
    }
  }
  return [...votes.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([k]): Node2 => {
      const [x, y] = k.split(',').map(Number);
      return [x, y];
    });
}

function windowsOverlap(a: BBox, b: BBox): boolean {
  return a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;
}

function makeOptions(kind: ViewKind, options: ShapeOption[], blocks: Block[]): Option[] {
  const plain = options[0].shape;
  const minMatched = Math.max(1, Math.ceil(plain.visible.size * MIN_MATCH_SHARE));
  const out: Option[] = [];
  const seen = new Set<string>();
  blocks.forEach((block, bi) => {
    const blockSet = new Set(block.segs);
    for (const opt of options) {
      for (const offset of voteTranslations(opt.shape.visible, block.segs)) {
        const id = `${bi}|${opt.variant}|${offset.join(',')}`;
        if (seen.has(id)) continue;
        seen.add(id);
        const placed = translate(opt.shape.visible, offset[0], offset[1]);
        const matched = countIn(placed, blockSet);
        if (matched < minMatched) continue;
        const placedHidden = translate(opt.shape.hidden, offset[0], offset[1]);
        const window: BBox = { minX: offset[0], minY: offset[1], maxX: offset[0] + opt.shape.width, maxY: offset[1] + opt.shape.height };
        if (opt.variant !== 'plain') {
          // Diagnose a typical mistake only when it is drawn exactly, with nothing else in its window.
          if (matched !== placed.size) continue;
          const strayInWindow = block.segs.some((k) => !placed.has(k) && !placedHidden.has(k) && insideWindow(k, window));
          if (strayInWindow) continue;
        }
        const exact = matched === placed.size && block.segs.every((k) => placed.has(k) || placedHidden.has(k));
        out.push({ kind, opt, block: bi, offset, placed, placedHidden, window, matched, exact });
      }
    }
  });
  return out
    .sort((a, b) => b.matched - a.matched || Number(a.opt.variant !== 'plain') - Number(b.opt.variant !== 'plain'))
    .slice(0, OPTIONS_PER_VIEW);
}

function insideWindow(k: SegKey, w: BBox): boolean {
  return segEndpoints(k).every(([x, y]) => x >= w.minX && x <= w.maxX && y >= w.minY && y <= w.maxY);
}

function distToWindow(k: SegKey, w: BBox): number {
  const [a, b] = segEndpoints(k);
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const dx = Math.max(w.minX - mx, 0, mx - w.maxX);
  const dy = Math.max(w.minY - my, 0, my - w.maxY);
  return Math.hypot(dx, dy);
}

interface Evaluation {
  combo: Array<Option | null>;
  /** Wrong segments plus position penalties. */
  errors: number;
  issues: number;
  variants: number;
  placement: PlacementResult;
}

interface Lines extends DrawnLines {
  all: SegSet;
  gradeHidden: boolean;
  side: ProfileSide;
  roles: Array<BlockRole | null>;
}

function evaluate(combo: Array<Option | null>, expected: ExpectedViews, lines: Lines): Evaluation | null {
  const { all: drawn, solid, dashed, gradeHidden } = lines;
  const chosen = combo.filter((o): o is Option => o !== null);
  for (let i = 0; i < chosen.length; i++)
    for (let j = i + 1; j < chosen.length; j++) if (windowsOverlap(chosen[i].window, chosen[j].window)) return null;
  const covered = new Set<SegKey>();
  const hidden = new Set<SegKey>();
  let missing = 0;
  let wrong = 0;
  combo.forEach((o, i) => {
    if (!o) {
      const plain = expected[VIEW_KINDS[i]][0].shape;
      missing += plain.visible.size + (gradeHidden ? plain.hidden.size : 0);
      return;
    }
    for (const k of o.placed) {
      covered.add(k);
      if (!drawn.has(k)) missing++;
      else if (dashed.has(k)) wrong++;
    }
    for (const k of o.placedHidden) {
      hidden.add(k);
      if (!gradeHidden) continue;
      if (!drawn.has(k)) missing++;
      else if (solid.has(k)) wrong++;
    }
  });
  let extra = 0;
  for (const k of drawn) if (!covered.has(k) && !hidden.has(k)) extra++;
  const windows: Partial<Record<ViewKind, BBox>> = {};
  combo.forEach((o, i) => { if (o) windows[VIEW_KINDS[i]] = o.window; });
  const placement = checkPlacement(windows, lines.side);
  const againstPosition = chosen.filter((o) => {
    const role = lines.roles[o.block];
    return !o.exact && role !== null && role.kind !== o.kind;
  }).length;
  return {
    combo,
    errors: extra + missing + wrong + POSITION_PENALTY * againstPosition,
    issues: placement.issues.length,
    variants: chosen.filter((o) => o.opt.variant !== 'plain').length,
    placement,
  };
}

function better(a: Evaluation, b: Evaluation | null): boolean {
  if (!b) return true;
  if (a.errors !== b.errors) return a.errors < b.errors;
  if (a.issues !== b.issues) return a.issues < b.issues;
  return a.variants < b.variants;
}

function isSegSet(d: SegSet | DrawnLines): d is SegSet {
  return d instanceof Set;
}

/** `drawn`: plain set (all solid) or segments split by line type. */
export function gradeToViews(expected: ExpectedViews, drawnInput: SegSet | DrawnLines, opts: GradeOptions = {}): ToViewsGrade {
  const split: DrawnLines = isSegSet(drawnInput) ? { solid: drawnInput, dashed: new Set() } : drawnInput;
  const gradeHidden = !!opts.gradeHidden;
  const drawn: SegSet = new Set([...split.solid, ...split.dashed]);
  const side = opts.profileSide ?? DEFAULT_PROFILE;
  const blocks = findBlocks(drawn);
  const roles = blockRoles(blocks.map((b) => b.box), side);
  const lines: Lines = { ...split, all: drawn, gradeHidden, side, roles };
  const blockOf = new Map<SegKey, number>();
  blocks.forEach((b, i) => b.segs.forEach((k) => blockOf.set(k, i)));

  const options = VIEW_KINDS.map((kind) => [...makeOptions(kind, expected[kind], blocks), null]);
  let best: Evaluation | null = null;
  for (const f of options[0])
    for (const t of options[1])
      for (const l of options[2]) {
        const e = evaluate([f, t, l], expected, lines);
        if (e && better(e, best)) best = e;
      }
  // The all-null combination is always valid, so best is set.
  const { combo, placement } = best!;

  const covered = new Set<SegKey>();
  const hidden = new Set<SegKey>();
  for (const o of combo) if (o) { o.placed.forEach((k) => covered.add(k)); o.placedHidden.forEach((k) => hidden.add(k)); }

  const attributed = new Map<ViewKind, SegKey[]>(VIEW_KINDS.map((k) => [k, []]));
  const stray: SegKey[] = [];
  for (const k of drawn) {
    if (covered.has(k) || hidden.has(k)) continue;
    const owners = combo.filter((o): o is Option => !!o && o.block === blockOf.get(k));
    if (!owners.length) {
      stray.push(k);
      continue;
    }
    owners.sort((a, b) => distToWindow(k, a.window) - distToWindow(k, b.window));
    attributed.get(owners[0].kind)!.push(k);
  }

  const views = {} as Record<ViewKind, ViewGrade>;
  VIEW_KINDS.forEach((kind, i) => {
    const o = combo[i];
    if (!o) {
      views[kind] = {
        kind, found: false, variant: 'plain', correct: false, window: null, offset: null,
        extra: [], missing: [], missingHidden: [], wrongStyle: [], hiddenDrawn: [],
      };
      return;
    }
    const plain = expected[kind][0].shape;
    const plainPlaced = translate(plain.visible, o.offset[0], o.offset[1]);
    const plainHidden = translate(plain.hidden, o.offset[0], o.offset[1]);
    const own = new Set<SegKey>([...[...o.placed].filter((k) => drawn.has(k)), ...attributed.get(kind)!]);
    const extra = [...own].filter((k) => !plainPlaced.has(k) && !plainHidden.has(k));
    const missing = [...plainPlaced].filter((k) => !drawn.has(k));
    const onHidden = [...plainHidden].filter((k) => !plainPlaced.has(k));
    const missingHidden = gradeHidden ? onHidden.filter((k) => !drawn.has(k)) : [];
    const wrongStyle = [
      ...[...plainPlaced].filter((k) => split.dashed.has(k)),
      ...(gradeHidden ? onHidden.filter((k) => split.solid.has(k)) : []),
    ];
    const hiddenDrawn = gradeHidden ? [] : onHidden.filter((k) => drawn.has(k));
    views[kind] = {
      kind,
      found: true,
      variant: o.opt.variant,
      correct:
        o.opt.variant === 'plain' && extra.length === 0 && missing.length === 0 && missingHidden.length === 0 && wrongStyle.length === 0,
      window: o.window,
      offset: o.offset,
      extra: extra.sort(),
      missing: missing.sort(),
      missingHidden: missingHidden.sort(),
      wrongStyle: wrongStyle.sort(),
      hiddenDrawn: hiddenDrawn.sort(),
    };
  });

  const hints: Partial<Record<ViewKind, PositionHint>> = {};
  roles.forEach((role, bi) => {
    if (!role || views[role.kind].found) return;
    const owner = combo.find((o) => o?.block === bi);
    const segs = [...blocks[bi].segs].sort();
    if (owner) {
      hints[role.kind] = { pos: role.pos, looksLike: owner.kind, missing: 0, extra: 0, segs };
      return;
    }
    hints[role.kind] = { pos: role.pos, looksLike: null, ...compareBlock(expected[role.kind][0].shape, blocks[bi]), segs };
  });

  return {
    views,
    hints,
    stray: stray.sort(),
    placement,
    gradeHidden,
    profileSide: lines.side,
    allCorrect: VIEW_KINDS.every((k) => views[k].correct) && placement.ok && stray.length === 0,
  };
}

/** Missing and extra lines of a block compared with a view, at the view's best position. */
function compareBlock(shape: ExpectedViews[ViewKind][number]['shape'], block: Block): { missing: number; extra: number } {
  let best = { missing: shape.visible.size, extra: block.segs.length };
  for (const [dx, dy] of voteTranslations(shape.visible, block.segs)) {
    const placed = translate(shape.visible, dx, dy);
    const hidden = translate(shape.hidden, dx, dy);
    const blockSet = new Set(block.segs);
    const missing = [...placed].filter((k) => !blockSet.has(k)).length;
    const extra = block.segs.filter((k) => !placed.has(k) && !hidden.has(k)).length;
    if (missing + extra < best.missing + best.extra) best = { missing, extra };
  }
  return best;
}
