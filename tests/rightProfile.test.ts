import { describe, expect, it } from 'vitest';
import { expectedViews } from '../src/core/grading/expected';
import { gradeToPiece, targetViews } from '../src/core/grading/gradeToPiece';
import { gradeToViews } from '../src/core/grading/gradeToViews';
import { checkPlacement } from '../src/core/grading/placement';
import { type Piece, pieceFrom } from '../src/core/piece';
import { decodeExercise, encodeExercise, exerciseFromJson, exerciseToJson, ExerciseError } from '../src/core/share/codec';
import { type SegKey, translate } from '../src/core/segments';
import { Shape } from '../src/core/shapes';
import { computeViews } from '../src/core/views';
import { poly, rect, segs, sorted } from './helpers';

/** Same asymmetric piece as in gradeToViews.test.ts (3 × 2 × 2). */
const piece: Piece = pieceFrom([3, 2, 2], [
  [0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0], [0, 1, 1], [2, 0, 1, Shape.WedgeXPos],
]);

function sheet(parts: Array<[Set<SegKey> | SegKey[], number, number]>): Set<SegKey> {
  const out = new Set<SegKey>();
  for (const [s, dx, dy] of parts) for (const k of translate(s, dx, dy)) out.add(k);
  return out;
}

describe('right profile: views', () => {
  it('shows the piece from +x, with its front on the left', () => {
    // Steps rising towards the back (the left-profile twin is in views.test.ts).
    const v = computeViews(pieceFrom([1, 2, 2], [[0, 0, 0], [0, 1, 0], [0, 1, 1]]), 'right');
    expect(v.profile.projection).toBe('right');
    expect(sorted(v.profile.visible)).toEqual(segs(poly([0, 0], [2, 0], [2, 2], [1, 2], [1, 1], [0, 1], [0, 0])));
  });

  it('differs from the left profile when the sides differ', () => {
    // A step seen from the left shows its edge; from the right, the tall face hides it.
    const step = pieceFrom([2, 1, 2], [[0, 0, 0], [1, 0, 0], [1, 0, 1]]);
    expect(sorted(computeViews(step, 'left').profile.visible)).toEqual(segs(rect(0, 0, 1, 2), poly([0, 1], [1, 1])));
    expect(sorted(computeViews(step, 'right').profile.visible)).toEqual(segs(rect(0, 0, 1, 2)));
    expect(sorted(computeViews(step, 'right').profile.hidden)).toEqual(segs(poly([0, 1], [1, 1])));
  });
});

describe('right profile: grading 3D to views', () => {
  const expected = expectedViews(piece, 'right');
  const plain = (k: 'front' | 'top' | 'profile') => expected[k][0].shape;
  // Right profile [2×2] at (1,4), front view [3×2] to its right at (4,4), plan below the front view.
  const FRONT: [number, number] = [4, 4];
  const TOP: [number, number] = [4, 1];
  const PROFILE: [number, number] = [1, 4];
  const opts = { profileSide: 'right' as const };

  it('accepts the right profile to the left of the front view', () => {
    const s = sheet([[plain('front').visible, ...FRONT], [plain('top').visible, ...TOP], [plain('profile').visible, ...PROFILE]]);
    const g = gradeToViews(expected, s, opts);
    expect(g.placement).toEqual({ ok: true, issues: [] });
    expect(g.profileSide).toBe('right');
    expect(g.allCorrect).toBe(true);
  });

  it('flags the right profile placed to the right of the front view', () => {
    const s = sheet([[plain('front').visible, 1, 4], [plain('top').visible, 1, 1], [plain('profile').visible, 5, 4]]);
    const g = gradeToViews(expected, s, opts);
    expect(g.views.profile.correct).toBe(true);
    expect(g.placement.issues).toEqual(['right-right']);
    expect(g.allCorrect).toBe(false);
  });

  it('detects the left profile drawn instead of the right one', () => {
    const left = expectedViews(piece, 'left').profile[0].shape.visible;
    const s = sheet([[plain('front').visible, ...FRONT], [plain('top').visible, ...TOP], [left, ...PROFILE]]);
    const g = gradeToViews(expected, s, opts);
    expect(g.views.profile.found).toBe(true);
    expect(g.views.profile.variant).toBe('other-profile');
    expect(g.views.profile.correct).toBe(false);
  });

  it('a left-profile exercise still wants the profile on the right', () => {
    const left = expectedViews(piece);
    const s = sheet([[left.front[0].shape.visible, ...FRONT], [left.top[0].shape.visible, ...TOP], [left.profile[0].shape.visible, ...PROFILE]]);
    expect(gradeToViews(left, s).placement.issues).toEqual(['left-left']);
  });
});

describe('right profile: placement rules', () => {
  const box = (minX: number, minY: number, maxX: number, maxY: number) => ({ minX, minY, maxX, maxY });
  const front = box(3, 4, 6, 6);
  const top = box(3, 0, 6, 2);
  it('accepts the profile one unit to the left', () => {
    expect(checkPlacement({ front, top, profile: box(0, 4, 2, 6) }, 'right').ok).toBe(true);
  });
  it('flags a profile touching the front view', () => {
    expect(checkPlacement({ front, top, profile: box(1, 4, 3, 6) }, 'right').issues).toEqual(['too-close']);
  });
  it('flags misaligned, below and above', () => {
    expect(checkPlacement({ front, top, profile: box(0, 5, 2, 7) }, 'right').issues).toEqual(['right-misaligned']);
    expect(checkPlacement({ front, top, profile: box(3.5, 0, 5, 2) }, 'right').issues).toContain('right-below');
    expect(checkPlacement({ front, top, profile: box(3.5, 7, 5, 9) }, 'right').issues).toEqual(['right-above']);
  });
  it('flags the three views in a row', () => {
    expect(checkPlacement({ front: box(0, 0, 3, 2), top: box(4, 0, 7, 2), profile: box(8, 0, 10, 2) }, 'right').issues).toEqual(['in-row-right']);
  });
});

describe('right profile: grading views to 3D', () => {
  it('accepts the teacher piece and compares the right profile', () => {
    // From the left the step edge shows; from the right it does not.
    const teacher = pieceFrom([2, 1, 2], [[0, 0, 0], [1, 0, 0], [1, 0, 1]]);
    expect(gradeToPiece(targetViews(teacher, 'right'), teacher, 'right').allCorrect).toBe(true);
    // Mirrored step: seen from the right it shows the step edge, which the teacher piece hides.
    const mirrored = pieceFrom([2, 1, 2], [[0, 0, 0], [1, 0, 0], [0, 0, 1]]);
    const g = gradeToPiece(targetViews(teacher, 'right'), mirrored, 'right');
    expect(g.views.profile.correct).toBe(false);
  });
});

describe('right profile: exercise codec', () => {
  const ex = { title: 'Escalón', mode: 'toViews' as const, piece };
  it('round-trips the right profile and keeps older links as left', async () => {
    const back = await decodeExercise(await encodeExercise({ ...ex, profileSide: 'right' }));
    expect(back.profileSide).toBe('right');
    expect((await decodeExercise(await encodeExercise(ex))).profileSide).toBeUndefined();
    expect(exerciseToJson(ex).r).toBeUndefined();
    expect(exerciseToJson({ ...ex, profileSide: 'left' }).r).toBeUndefined();
    const toPiece = await decodeExercise(await encodeExercise({ ...ex, mode: 'toPiece', profileSide: 'right' }));
    expect(toPiece.profileSide).toBe('right');
  });
  it('rejects a bad profile flag', () => {
    expect(() => exerciseFromJson({ ...exerciseToJson(ex), r: 2 })).toThrow(ExerciseError);
  });
});
