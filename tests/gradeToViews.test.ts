import { describe, expect, it } from 'vitest';
import { expectedViews } from '../src/core/grading/expected';
import { gradeToViews } from '../src/core/grading/gradeToViews';
import { checkPlacement } from '../src/core/grading/placement';
import { findBlocks } from '../src/core/grading/blocks';
import { type Piece, pieceFrom } from '../src/core/piece';
import { type SegKey, translate } from '../src/core/segments';
import { Shape } from '../src/core/shapes';
import { computeView } from '../src/core/views';
import { poly, rect } from './helpers';

/**
 * Asymmetric test piece, 3 × 2 × 2:
 * bottom row of three cubes at the front, a cube behind the left one with a
 * cube on top, and a wedge rising to +x on the front-right cube.
 */
const piece: Piece = pieceFrom([3, 2, 2], [
  [0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0], [0, 1, 1], [2, 0, 1, Shape.WedgeXPos],
]);
const expected = expectedViews(piece);
const plain = (k: 'front' | 'top' | 'profile') => expected[k][0].shape;

/** Sheet with the views placed at the given offsets (lower-left corner of each view). */
function sheet(parts: Array<[Set<SegKey> | SegKey[], number, number]>): Set<SegKey> {
  const out = new Set<SegKey>();
  for (const [segs, dx, dy] of parts) for (const k of translate(segs, dx, dy)) out.add(k);
  return out;
}

// Correct European layout: plan at (1,1) [3×2], front above at (1,4) [3×2], left at (5,4) [2×2].
const FRONT: [number, number] = [1, 4];
const TOP: [number, number] = [1, 1];
const LEFT: [number, number] = [5, 4];
const perfect = () =>
  sheet([[plain('front').visible, ...FRONT], [plain('top').visible, ...TOP], [plain('profile').visible, ...LEFT]]);

describe('expected views', () => {
  it('normalizes views and offers typical-mistake variants', () => {
    expect(plain('front').width).toBe(3);
    expect(plain('top').height).toBe(2);
    expect(expected.profile.map((o) => o.variant)).toEqual(['plain', 'other-profile']);
    expect(expected.top.length).toBeGreaterThan(1);
  });
});

describe('blocks', () => {
  it('keeps a hole with its outline and separates distant views', () => {
    const segs = [...rect(0, 0, 3, 3), ...rect(1, 1, 2, 2), ...rect(5, 0, 6, 1)];
    const blocks = findBlocks(segs);
    expect(blocks).toHaveLength(2);
    expect(blocks.map((b) => b.segs.length).sort((a, b) => a - b)).toEqual([4, 16]);
  });
});

describe('grading 3D to views', () => {
  it('accepts perfect views in the European layout', () => {
    const g = gradeToViews(expected, perfect());
    expect(g.views.front.correct).toBe(true);
    expect(g.views.top.correct).toBe(true);
    expect(g.views.profile.correct).toBe(true);
    expect(g.placement).toEqual({ ok: true, issues: [] });
    expect(g.allCorrect).toBe(true);
  });

  it('accepts any separation of at least one unit', () => {
    const s = sheet([[plain('front').visible, 2, 8], [plain('top').visible, 2, 1], [plain('profile').visible, 9, 8]]);
    expect(gradeToViews(expected, s).allCorrect).toBe(true);
  });

  it('marks one extra line', () => {
    const s = perfect();
    s.add('1,4,p'); // a diagonal inside the front view (sheet coords)
    const g = gradeToViews(expected, s);
    expect(g.views.front.correct).toBe(false);
    expect(g.views.front.extra).toEqual(['1,4,p']);
    expect(g.views.front.missing).toEqual([]);
    expect(g.views.top.correct && g.views.profile.correct && g.placement.ok).toBe(true);
    expect(g.allCorrect).toBe(false);
  });

  it('marks one missing line', () => {
    const s = perfect();
    const removed = [...translate(plain('top').visible, ...TOP)].sort()[0];
    s.delete(removed);
    const g = gradeToViews(expected, s);
    expect(g.views.top.correct).toBe(false);
    expect(g.views.top.missing).toEqual([removed]);
    expect(g.views.top.extra).toEqual([]);
    expect(g.views.front.correct).toBe(true);
  });

  it('detects the three views in a row', () => {
    const s = sheet([[plain('front').visible, 1, 1], [plain('top').visible, 5, 1], [plain('profile').visible, 9, 1]]);
    const g = gradeToViews(expected, s);
    expect(g.views.front.correct && g.views.top.correct && g.views.profile.correct).toBe(true);
    expect(g.placement.ok).toBe(false);
    expect(g.placement.issues).toContain('in-row');
    expect(g.allCorrect).toBe(false);
  });

  it('detects the right profile drawn instead of the left one', () => {
    const right = computeView(piece, 'right');
    const s = sheet([[plain('front').visible, ...FRONT], [plain('top').visible, ...TOP], [right.visible, ...LEFT]]);
    const g = gradeToViews(expected, s);
    expect(g.views.profile.found).toBe(true);
    expect(g.views.profile.variant).toBe('other-profile');
    expect(g.views.profile.correct).toBe(false);
    expect(g.views.front.correct && g.views.top.correct).toBe(true);
  });

  it('detects a flipped plan', () => {
    const flip = expected.top.find((o) => o.variant === 'plan-flip-v')!;
    const s = sheet([[plain('front').visible, ...FRONT], [flip.shape.visible, ...TOP], [plain('profile').visible, ...LEFT]]);
    const g = gradeToViews(expected, s);
    expect(g.views.top.variant).toBe('plan-flip-v');
    expect(g.views.top.correct).toBe(false);
  });

  it('does not penalize a line drawn on a hidden edge', () => {
    // A frame with a hole: from above, the hole's edges are hidden.
    const frame = pieceFrom([3, 1, 3], [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 0, 1], [2, 0, 1], [0, 0, 2], [1, 0, 2], [2, 0, 2]]);
    const ex = expectedViews(frame);
    const top = ex.top[0].shape;
    expect(top.hidden.size).toBeGreaterThan(0);
    const s = sheet([
      [ex.front[0].shape.visible, 1, 3],
      [top.visible, 1, 1],
      [top.hidden, 1, 1],
      [ex.profile[0].shape.visible, 5, 3],
    ]);
    const g = gradeToViews(ex, s);
    expect(g.views.top.correct).toBe(true);
    expect(g.views.top.hiddenDrawn.length).toBe(top.hidden.size);
    expect(g.allCorrect).toBe(true);
  });

  describe('hidden edges (dashed lines)', () => {
    // A frame with a hole: from above, the hole's edges are hidden.
    const frame = pieceFrom([3, 1, 3], [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 0, 1], [2, 0, 1], [0, 0, 2], [1, 0, 2], [2, 0, 2]]);
    const ex = expectedViews(frame);
    const top = ex.top[0].shape;
    const solid = () => sheet([[ex.front[0].shape.visible, 1, 3], [top.visible, 1, 1], [ex.profile[0].shape.visible, 5, 3]]);
    const dashedHidden = () => sheet([[top.hidden, 1, 1], [ex.profile[0].shape.hidden, 5, 3]]);
    const hiddenCount = top.hidden.size + ex.profile[0].shape.hidden.size;

    it('requires hidden edges, dashed, when they are graded', () => {
      const without = gradeToViews(ex, { solid: solid(), dashed: new Set() }, { gradeHidden: true });
      expect(without.views.top.correct).toBe(false);
      expect(without.views.top.missingHidden.length).toBe(top.hidden.size);
      expect(without.views.profile.missingHidden.length).toBe(hiddenCount - top.hidden.size);
      expect(without.views.top.missing).toEqual([]);

      const ok = gradeToViews(ex, { solid: solid(), dashed: dashedHidden() }, { gradeHidden: true });
      expect(ok.allCorrect).toBe(true);
    });

    it('flags hidden edges drawn solid when they are graded, but not otherwise', () => {
      const s = solid();
      for (const k of dashedHidden()) s.add(k);
      const graded = gradeToViews(ex, { solid: s, dashed: new Set() }, { gradeHidden: true });
      expect(graded.views.top.wrongStyle.length).toBe(top.hidden.size);
      expect(graded.views.top.extra).toEqual([]);
      expect(graded.allCorrect).toBe(false);
      expect(gradeToViews(ex, { solid: s, dashed: new Set() }).allCorrect).toBe(true);
    });

    it('accepts dashed hidden edges when they are not graded', () => {
      const g = gradeToViews(ex, { solid: solid(), dashed: dashedHidden() });
      expect(g.allCorrect).toBe(true);
      expect(g.views.top.hiddenDrawn.length + g.views.profile.hiddenDrawn.length).toBe(hiddenCount);
    });

    it('flags a visible edge drawn dashed in both modes', () => {
      const s = solid();
      const edge = [...translate(top.visible, 1, 1)][0];
      s.delete(edge);
      for (const gradeHidden of [false, true]) {
        const dashed = new Set([edge, ...(gradeHidden ? dashedHidden() : [])]);
        const g = gradeToViews(ex, { solid: s, dashed }, { gradeHidden });
        expect(g.views.top.wrongStyle).toEqual([edge]);
        expect(g.views.top.missing).toEqual([]);
        expect(g.allCorrect).toBe(false);
      }
    });

    it('counts a dashed line where there is no edge as extra', () => {
      const dashed = new Set(poly([1, 1], [2, 2]));
      const g = gradeToViews(ex, { solid: solid(), dashed });
      expect(g.views.top.extra).toEqual([...dashed]);
    });
  });

  it('detects a plan that is not aligned with the front view', () => {
    const s = sheet([[plain('front').visible, ...FRONT], [plain('top').visible, 2, 1], [plain('profile').visible, ...LEFT]]);
    const g = gradeToViews(expected, s);
    expect(g.views.top.correct).toBe(true);
    expect(g.placement.issues).toEqual(['top-misaligned']);
  });

  it('detects a plan above the front view and a profile on the left', () => {
    const s = sheet([[plain('front').visible, 4, 1], [plain('top').visible, 4, 4], [plain('profile').visible, 1, 1]]);
    const g = gradeToViews(expected, s);
    expect(g.placement.issues).toEqual(expect.arrayContaining(['top-above', 'left-left']));
  });

  it('reports stray lines away from the views', () => {
    const s = perfect();
    for (const k of poly([12, 12], [13, 12])) s.add(k);
    const g = gradeToViews(expected, s);
    expect(g.stray).toEqual(['12,12,h']);
    expect(g.views.front.correct && g.views.top.correct && g.views.profile.correct).toBe(true);
    expect(g.allCorrect).toBe(false);
  });

  it('resolves identical views (a cube) using the European layout', () => {
    const cube = expectedViews(pieceFrom([1, 1, 1], [[0, 0, 0]]));
    const s = sheet([[rect(0, 0, 1, 1), 1, 3], [rect(0, 0, 1, 1), 1, 1], [rect(0, 0, 1, 1), 3, 3]]);
    const g = gradeToViews(cube, s);
    expect(g.allCorrect).toBe(true);
  });

  it('reports missing views and an incomplete layout for an empty sheet', () => {
    const g = gradeToViews(expected, new Set());
    expect(g.views.front.found).toBe(false);
    expect(g.placement.issues).toEqual(['incomplete']);
  });

  it('finds views that touch each other (no gap) and reports it', () => {
    const s = sheet([[plain('front').visible, 1, 3], [plain('top').visible, 1, 1], [plain('profile').visible, 4, 3]]);
    const g = gradeToViews(expected, s);
    expect(g.views.front.correct && g.views.top.correct && g.views.profile.correct).toBe(true);
    expect(g.placement.issues).toEqual(['too-close']);
  });
});

describe('placement rules', () => {
  const box = (minX: number, minY: number, maxX: number, maxY: number) => ({ minX, minY, maxX, maxY });
  it('accepts the European layout', () => {
    expect(checkPlacement({ front: box(0, 4, 3, 6), top: box(0, 0, 3, 2), profile: box(5, 4, 7, 6) }).ok).toBe(true);
  });
  it('flags a misaligned profile', () => {
    expect(checkPlacement({ front: box(0, 4, 3, 6), top: box(0, 0, 3, 2), profile: box(5, 5, 7, 7) }).issues).toEqual(['left-misaligned']);
  });
  it('flags a plan to the right of the front view that is not part of a row', () => {
    expect(checkPlacement({ front: box(0, 4, 3, 6), top: box(5, 4, 8, 6), profile: box(0, 0, 2, 2) }).issues).toEqual(['top-right', 'left-below']);
  });
});
