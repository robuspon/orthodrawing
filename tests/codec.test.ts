import { describe, expect, it } from 'vitest';
import {
  ExerciseError, codeFromLink, decodeExercise, encodeExercise, exerciseFromFile, exerciseFromJson, exerciseToFile,
  exerciseToJson, fromBase64Url, slug, toBase64Url,
} from '../src/core/share/codec';
import type { Exercise } from '../src/core/share/exercise';
import { pieceFrom } from '../src/core/piece';
import { Shape } from '../src/core/shapes';

const piece = pieceFrom([4, 3, 2], [[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 1, 1, Shape.WedgeYNeg]]);
const ex = (mode: Exercise['mode']): Exercise => ({ title: 'Pieza en L con rampa', mode, piece });

async function rejects(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toBeInstanceOf(ExerciseError);
  await expect(p).rejects.toMatchObject({ code });
}

describe('exercise codec', () => {
  it('round-trips both exercise modes', async () => {
    for (const mode of ['toViews', 'toPiece'] as const) {
      const code = await encodeExercise(ex(mode));
      expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
      const back = await decodeExercise(code);
      expect(back.title).toBe('Pieza en L con rampa');
      expect(back.mode).toBe(mode);
      expect([back.piece.nx, back.piece.ny, back.piece.nz]).toEqual([4, 3, 2]);
      expect(Array.from(back.piece.cells)).toEqual(Array.from(piece.cells));
    }
  });

  it('keeps the hidden-edge grading option (views only) and accepts older links without it', async () => {
    const graded = await decodeExercise(await encodeExercise({ ...ex('toViews'), gradeHidden: true }));
    expect(graded.gradeHidden).toBe(true);
    const plain = await decodeExercise(await encodeExercise(ex('toViews')));
    expect(plain.gradeHidden).toBeUndefined();
    expect(exerciseToJson({ ...ex('toPiece'), gradeHidden: true }).h).toBeUndefined();
    expect(() => exerciseFromJson({ ...exerciseToJson(ex('toViews')), h: 7 })).toThrow(ExerciseError);
  });

  it('keeps the isometric answer, its side and hidden-edge grading; older links answer with blocks', async () => {
    const iso = await decodeExercise(await encodeExercise({ ...ex('toPiece'), answer: 'iso', isoSide: 'right', gradeHidden: true }));
    expect(iso.answer).toBe('iso');
    expect(iso.isoSide).toBe('right');
    expect(iso.gradeHidden).toBe(true);
    const left = await decodeExercise(await encodeExercise({ ...ex('toPiece'), answer: 'iso' }));
    expect(left.isoSide).toBeUndefined();
    expect(left.gradeHidden).toBeUndefined();
    const blocks = await decodeExercise(await encodeExercise(ex('toPiece')));
    expect(blocks.answer).toBeUndefined();
    // Only meaningful in "views to 3D" with an isometric answer.
    expect(exerciseToJson({ ...ex('toViews'), answer: 'iso', isoSide: 'right' })).not.toHaveProperty('a');
    expect(exerciseToJson({ ...ex('toPiece'), isoSide: 'right' })).not.toHaveProperty('w');
    expect(exerciseFromJson({ ...exerciseToJson(ex('toViews')), a: 'i' }).answer).toBeUndefined();
    expect(() => exerciseFromJson({ ...exerciseToJson(ex('toPiece')), a: 'x' })).toThrow(ExerciseError);
    expect(() => exerciseFromJson({ ...exerciseToJson(ex('toPiece')), a: 'i', w: 2 })).toThrow(ExerciseError);
  });

  it('keeps the hidden edges in the views of views-to-3D exercises; older links show none', async () => {
    for (const answer of [undefined, 'iso'] as const) {
      const back = await decodeExercise(await encodeExercise({ ...ex('toPiece'), answer, viewsHidden: true }));
      expect(back.viewsHidden).toBe(true);
    }
    expect((await decodeExercise(await encodeExercise(ex('toPiece')))).viewsHidden).toBeUndefined();
    expect(exerciseToJson({ ...ex('toViews'), viewsHidden: true })).not.toHaveProperty('o');
    expect(exerciseFromJson({ ...exerciseToJson(ex('toViews')), o: 1 }).viewsHidden).toBeUndefined();
    expect(() => exerciseFromJson({ ...exerciseToJson(ex('toPiece')), o: 3 })).toThrow(ExerciseError);
  });

  it('keeps links short', async () => {
    const big = pieceFrom([6, 6, 6], Array.from({ length: 36 }, (_, i) => [i % 6, Math.floor(i / 6), 0] as [number, number, number]));
    const code = await encodeExercise({ title: 'Grande', mode: 'toPiece', piece: big });
    expect(code.length).toBeLessThan(120);
  });

  it('obfuscates views-to-3D exercises but not the others', async () => {
    const plain = fromBase64Url(await encodeExercise(ex('toViews')));
    const obf = fromBase64Url(await encodeExercise(ex('toPiece')));
    expect(plain[0]).toBe(1);
    expect(obf[0]).toBe(2);
  });

  it('extracts the code from links and hashes', () => {
    expect(codeFromLink('https://example.org/vistas/index.html#e=abc_-1')).toBe('abc_-1');
    expect(codeFromLink('  #e=xyz ')).toBe('xyz');
    expect(codeFromLink('xyz')).toBe('xyz');
  });

  it('rejects damaged codes with a clear error', async () => {
    const code = await encodeExercise(ex('toViews'));
    await rejects(decodeExercise('***'), 'format');
    await rejects(decodeExercise(''), 'format');
    await rejects(decodeExercise(code.slice(0, 8)), 'format');
    await rejects(decodeExercise('Z' + code.slice(1)), 'format');
    const bytes = fromBase64Url(code);
    bytes[bytes.length - 3] ^= 0xff;
    await expect(decodeExercise(toBase64Url(bytes))).rejects.toBeInstanceOf(ExerciseError);
  });

  it('validates the decoded data', () => {
    const good = exerciseToJson(ex('toViews'));
    expect(exerciseFromJson(good).title).toBe('Pieza en L con rampa');
    expect(() => exerciseFromJson({ ...good, v: 2 })).toThrow(expect.objectContaining({ code: 'version' }));
    expect(() => exerciseFromJson({ ...good, m: 'x' })).toThrow(expect.objectContaining({ code: 'mode' }));
    expect(() => exerciseFromJson({ ...good, s: [7, 3, 2] })).toThrow(expect.objectContaining({ code: 'size' }));
    expect(() => exerciseFromJson({ ...good, c: good.c.slice(1) })).toThrow(expect.objectContaining({ code: 'cells' }));
    expect(() => exerciseFromJson({ ...good, c: good.c.replace('1', '9') })).toThrow(expect.objectContaining({ code: 'cells' }));
    expect(() => exerciseFromJson({ ...good, c: '0'.repeat(good.c.length) })).toThrow(expect.objectContaining({ code: 'empty' }));
    // Something on top of a wedge.
    const onWedge = { ...good, s: [1, 1, 2] as [number, number, number], c: '21' };
    expect(() => exerciseFromJson(onWedge)).toThrow(expect.objectContaining({ code: 'piece' }));
    expect(() => exerciseFromJson(null)).toThrow(expect.objectContaining({ code: 'format' }));
  });

  it('round-trips through a file and rejects other JSON files', async () => {
    const text = await exerciseToFile(ex('toPiece'));
    expect(JSON.parse(text).title).toBe('Pieza en L con rampa');
    expect((await exerciseFromFile(text)).mode).toBe('toPiece');
    await rejects(exerciseFromFile('{"hello":1}'), 'format');
    await rejects(exerciseFromFile('not json'), 'format');
  });

  it('builds safe file names', () => {
    expect(slug('Pieza en L — 3.º ESO')).toBe('pieza_en_l_3_eso');
    expect(slug('¡¡!!')).toBe('ejercicio');
    expect(slug('Ñandú Peña')).toBe('nandu_pena');
    // Other scripts are kept (Cyrillic keeps й and ё), punctuation is not.
    expect(slug('Иван Петров-Йорк')).toBe('иван_петров_йорк');
    expect(slug('Ёлка')).toBe('ёлка');
    expect(slug('李明')).toBe('李明');
    expect(slug('ليلى حسن')).toBe('ليلى_حسن');
    expect(slug('a/b\\c:d*e?f"g<h>i|j')).toBe('a_b_c_d_e_f_g_h_i_j');
    expect(Array.from(slug('长'.repeat(60))).length).toBe(40);
  });
});
