import { describe, expect, it } from 'vitest';
import { pieceFrom } from '../src/core/piece';
import { ExerciseError, decodeExercise, encodeExercise, exerciseFromJson, exerciseToJson } from '../src/core/share/codec';
import { DEAD_ZONE, allowedAzimuth, inDeadZone, wrapAngle } from '../src/ui/editor3d/orbitLimits';

const DEG = Math.PI / 180;

describe('limited rotation: azimuth', () => {
  it('wraps angles to (-π, π]', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-100 * DEG)).toBeCloseTo(-100 * DEG);
  });

  it('forbids directions close to the four axes (front, back, sides)', () => {
    for (const axis of [0, 90, 180, -90]) {
      expect(inDeadZone((axis + 5) * DEG)).toBe(true);
      expect(inDeadZone((axis - 19) * DEG)).toBe(true);
      expect(inDeadZone((axis + 25) * DEG)).toBe(false);
    }
  });

  it('leaves the initial views (front-left and front-right) alone', () => {
    // Directions of the initial camera: (∓1, -1.15) in plan.
    for (const x of [-1, 1]) {
      const az = Math.atan2(-1.15, x);
      expect(inDeadZone(az)).toBe(false);
      expect(allowedAzimuth(az)).toBeCloseTo(az);
    }
  });

  it('holds the camera at the edge of a dead zone, and jumps across past its middle', () => {
    // Front axis: azimuth -90°. Coming from the front-left (-130°) towards it.
    expect(allowedAzimuth(-100 * DEG)).toBeCloseTo(-90 * DEG - DEAD_ZONE);
    expect(allowedAzimuth(-91 * DEG)).toBeCloseTo(-90 * DEG - DEAD_ZONE);
    expect(allowedAzimuth(-89 * DEG)).toBeCloseTo(-90 * DEG + DEAD_ZONE);
    // Across ±180° (the -x axis).
    expect(allowedAzimuth(178 * DEG)).toBeCloseTo(180 * DEG - DEAD_ZONE);
    expect(Math.abs(allowedAzimuth(-178 * DEG))).toBeCloseTo(180 * DEG - DEAD_ZONE);
  });

  it('never shows an axis direction', () => {
    for (let a = -180; a <= 180; a += 0.5) expect(inDeadZone(allowedAzimuth(a * DEG))).toBe(false);
  });
});

describe('limited rotation: exercise codec', () => {
  const piece = pieceFrom([2, 1, 1], [[0, 0, 0], [1, 0, 0]]);
  const ex = { title: 'Giro', mode: 'toViews' as const, piece };

  it('round-trips no rotation and free rotation; limited is the default and is not written', async () => {
    expect((await decodeExercise(await encodeExercise({ ...ex, rotation: 'none' }))).rotation).toBe('none');
    expect((await decodeExercise(await encodeExercise({ ...ex, rotation: 'free' }))).rotation).toBe('free');
    expect((await decodeExercise(await encodeExercise(ex))).rotation).toBeUndefined();
    expect(exerciseToJson({ ...ex, rotation: 'limited' }).g).toBeUndefined();
  });

  it('only applies to "3D to views"', () => {
    expect(exerciseToJson({ ...ex, mode: 'toPiece', rotation: 'none' }).g).toBeUndefined();
    expect(exerciseFromJson({ ...exerciseToJson(ex), m: 'p', g: 'n' }).rotation).toBeUndefined();
  });

  it('rejects a bad rotation flag', () => {
    expect(() => exerciseFromJson({ ...exerciseToJson(ex), g: 'x' })).toThrow(ExerciseError);
  });
});
