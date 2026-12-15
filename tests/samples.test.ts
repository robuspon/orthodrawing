import { describe, expect, it } from 'vitest';
import { SAMPLES } from '../src/core/samples';
import { countFilled, isConnected, validatePiece } from '../src/core/piece';
import { decodeExercise, encodeExercise } from '../src/core/share/codec';
import { computeViews } from '../src/core/views';
import { gradeToPiece, targetViews } from '../src/core/grading/gradeToPiece';
import { findAmbiguousPiece } from '../src/core/iso/ambiguity';
import { edgeOnRamps } from '../src/core/iso/isoView';
import { gradesHidden, isIsoAnswer } from '../src/core/share/exercise';

describe('sample exercises', () => {
  it('has 4 to 7 samples with both exercise types and wedges, by increasing level', () => {
    expect(SAMPLES.length).toBeGreaterThanOrEqual(4);
    expect(SAMPLES.length).toBeLessThanOrEqual(7);
    expect(SAMPLES.map((s) => s.level)).toEqual(SAMPLES.map((_, i) => i + 1));
    expect(new Set(SAMPLES.map((s) => s.exercise.mode)).size).toBe(2);
    expect(SAMPLES.some((s) => [...s.exercise.piece.cells].some((c) => c > 1))).toBe(true);
    expect(SAMPLES.some((s) => [...s.exercise.piece.cells].every((c) => c <= 1))).toBe(true);
  });

  for (const s of SAMPLES) {
    it(`${s.level}: ${s.exercise.title} is a valid, connected piece that survives encoding`, async () => {
      const p = s.exercise.piece;
      expect(validatePiece(p)).toEqual([]);
      expect(isConnected(p)).toBe(true);
      expect(countFilled(p)).toBeGreaterThan(0);
      const v = computeViews(p);
      expect(v.front.visible.size).toBeGreaterThan(3);
      const back = await decodeExercise(await encodeExercise(s.exercise));
      expect(Array.from(back.piece.cells)).toEqual(Array.from(p.cells));
      expect(gradeToPiece(targetViews(p), p).allCorrect).toBe(true);
    });
  }

  it('has isometric samples, with and without wedges', () => {
    const iso = SAMPLES.filter((s) => isIsoAnswer(s.exercise));
    expect(iso.length).toBe(2);
    expect(iso.some((s) => [...s.exercise.piece.cells].some((c) => c > 1))).toBe(true);
    expect(iso.some((s) => [...s.exercise.piece.cells].every((c) => c <= 1))).toBe(true);
  });

  for (const s of SAMPLES.filter((x) => isIsoAnswer(x.exercise))) {
    const e = s.exercise;
    it(`${s.level}: ${e.title} gets no warning in the create screen`, () => {
      const isoSide = e.isoSide ?? 'left';
      expect(edgeOnRamps(e.piece, isoSide)).toBe(0);
      expect(findAmbiguousPiece(e.piece, e.profileSide ?? 'left', isoSide, gradesHidden(e), !!e.viewsHidden)).toBeNull();
    });
  }
});
