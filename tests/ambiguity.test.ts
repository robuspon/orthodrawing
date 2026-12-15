import { describe, expect, it } from 'vitest';
import { findAmbiguousPiece } from '../src/core/iso/ambiguity';
import { computeIsoView } from '../src/core/iso/isoView';
import { normalizeIso } from '../src/core/iso/isoLattice';
import { gradeToPiece, targetViews } from '../src/core/grading/gradeToPiece';
import { type Piece, countFilled, pieceFrom } from '../src/core/piece';
import { SAMPLES } from '../src/core/samples';
import { setsEqual } from '../src/core/segments';
import type { ProfileSide } from '../src/core/views';

const block = pieceFrom([2, 2, 2], [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]);

/** The alternative must have the same views and a different perspective. */
function expectRealAlternative(p: Piece, alt: Piece, side: ProfileSide, isoSide: ProfileSide): void {
  expect(gradeToPiece(targetViews(p, side), alt, side).allCorrect).toBe(true);
  const a = computeIsoView(p, isoSide);
  const b = computeIsoView(alt, isoSide);
  const same = setsEqual(normalizeIso(a.visible), normalizeIso(b.visible)) && setsEqual(normalizeIso(a.hidden), normalizeIso(b.hidden));
  expect(same).toBe(false);
}

describe('findAmbiguousPiece', () => {
  it('finds nothing when the perspective shows the same faces as the views', () => {
    // From the front-left the views and the perspective show the same three faces.
    expect(findAmbiguousPiece(block, 'left', 'left', false)).toBeNull();
  });

  it('finds a hidden notch on the face that only the perspective shows', () => {
    // Left profile, perspective from the right: the right face is in no view.
    const alt = findAmbiguousPiece(block, 'left', 'right', false);
    expect(alt).not.toBeNull();
    expect(countFilled(alt!.alternative)).toBe(7);
    expect(alt!.to).toBe(0);
    expect(alt!.from).not.toBe(0);
    expectRealAlternative(block, alt!.alternative, 'left', 'right');
  });

  it('finds nothing when the views show the hidden edges that tell the pieces apart', () => {
    expect(findAmbiguousPiece(block, 'left', 'right', false, true)).toBeNull();
    expect(findAmbiguousPiece(block, 'left', 'left', true, true)).toBeNull();
  });

  it('counts hidden edges when they are graded', () => {
    // The missing back corner shows only as hidden lines from the front-left.
    const alt = findAmbiguousPiece(block, 'left', 'left', true);
    expect(alt).not.toBeNull();
    expectRealAlternative(block, alt!.alternative, 'left', 'left');
  });

  it('does not suggest hollows inside the piece', () => {
    const cells: [number, number, number][] = [];
    for (let z = 0; z < 3; z++) for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) cells.push([x, y, z]);
    const cube3 = pieceFrom([3, 3, 3], cells);
    // Only the centre cell is enclosed; a hollow there would change hidden edges only.
    const alt = findAmbiguousPiece(cube3, 'left', 'left', true);
    if (alt) expect(alt.alternative.cells[1 + 3 * (1 + 3 * 1)]).not.toBe(0);
  });

  it('finds nothing for a thin piece whose every block shows in a view', () => {
    const l = pieceFrom([2, 2, 1], [[0, 0, 0], [1, 0, 0], [0, 1, 0]]);
    for (const side of ['left', 'right'] as const) for (const iso of ['left', 'right'] as const) expect(findAmbiguousPiece(l, side, iso, true)).toBeNull();
  });

  it('does not suggest a block turned into a ramp seen edge-on', () => {
    // A bar with a gable roof: the top right cube could be a ramp rising to the
    // front with the same views, but from the front-left that ramp is edge-on.
    const p = pieceFrom([4, 1, 3], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [1, 0, 2, 2], [2, 0, 0], [2, 0, 1], [2, 0, 2, 3], [3, 0, 0], [3, 0, 1]]);
    expect(findAmbiguousPiece(p, 'left', 'left', false)).toBeNull();
  });

  it('only returns real alternatives for the samples', () => {
    for (const s of SAMPLES)
      for (const side of ['left', 'right'] as const)
        for (const iso of ['left', 'right'] as const) {
          const alt = findAmbiguousPiece(s.exercise.piece, side, iso, false);
          if (alt) expectRealAlternative(s.exercise.piece, alt.alternative, side, iso);
        }
  });
});
