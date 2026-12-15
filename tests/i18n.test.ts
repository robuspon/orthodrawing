import { describe, expect, it } from 'vitest';
import { ar } from '../src/i18n/ar';
import { ca } from '../src/i18n/ca';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import { es, type Messages } from '../src/i18n/es';
import { eu } from '../src/i18n/eu';
import { fr } from '../src/i18n/fr';
import { gl } from '../src/i18n/gl';
import { it as itMessages } from '../src/i18n/it';
import { pt } from '../src/i18n/pt';
import { ru } from '../src/i18n/ru';
import { zh } from '../src/i18n/zh';

const DICTS: Record<string, Messages> = { es, ca, eu, gl, en, fr, de, pt, it: itMessages, ar, ru, zh };

/** Every text, with the functions called on sample values. */
function texts(obj: unknown, path = ''): Array<[string, string]> {
  if (typeof obj === 'string') return [[path, obj]];
  if (typeof obj === 'function') {
    const fn = obj as (...a: unknown[]) => unknown;
    if (path.endsWith('.blockLooksLike')) return [[`${path}()`, String(fn('topLeft', 'left', 'front'))]];
    if (path.endsWith('.blockMismatch')) return [[`${path}()`, String(fn('below', 'top', { missing: 2, extra: 1 }))]];
    const counts = { extra: 2, missing: 1, missingHidden: 3, wrongStyle: 1 };
    return [1, 2, 5, 21].map((n) => [`${path}(${n})`, String((obj as (...a: unknown[]) => unknown)(obj.length === 2 ? 'X' : n, counts))]);
  }
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => texts(v, path ? `${path}.${k}` : k));
}

describe('translations', () => {
  for (const [code, d] of Object.entries(DICTS)) {
    it(`${code}: no empty texts and no placeholders left`, () => {
      for (const [path, s] of texts(d)) {
        expect(s.trim(), path).not.toBe('');
        expect(s, path).not.toMatch(/undefined|NaN|\$\{/);
      }
    });

    it(`${code}: sentences name the front arrow with its label`, () => {
      expect(d.editor.resetViewTitle).toContain(d.editor.frontLabel);
      expect(d.grade.rotatedPlan).toContain(d.editor.frontLabel);
    });

    it(`${code}: messages about a drawing where a view goes, for every position and view`, () => {
      const positions = ['topLeft', 'top', 'topRight', 'below', 'right', 'left'] as const;
      const names = ['front', 'top', 'left', 'right'] as const;
      for (const pos of positions)
        for (const a of names)
          for (const b of names) {
            if (a === b) continue;
            const looks = d.grade.blockLooksLike(pos, a, b);
            expect(looks, `${pos} ${a} ${b}`).not.toMatch(/undefined|NaN|\$\{/);
          }
      for (const pos of positions)
        for (const v of names) {
          const msg = d.grade.blockMismatch(pos, v, { missing: 3, extra: 5 });
          expect(msg).not.toMatch(/undefined|NaN|\$\{/);
          expect(msg).toContain('3');
          expect(msg).toContain('5');
          expect(d.grade.blockMismatch(pos, v, { missing: 1, extra: 0 })).not.toMatch(/undefined|NaN|0/);
        }
    });

    it(`${code}: view messages mention the view and every count`, () => {
      const msg = d.grade.viewErrors('VIEW', { extra: 2, missing: 3, missingHidden: 4, wrongStyle: 5 });
      for (const part of ['VIEW', '2', '3', '4', '5']) expect(msg).toContain(part);
    });
  }
});
