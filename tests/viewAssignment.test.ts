/**
 * Which drawn block is which view, when the drawing is incomplete or
 * misplaced, and the messages the student gets. Piece of level 1 ("Escalón"):
 * front view an L of 3 × 2, plan 3 × 2 with an inner line, left profile 2 × 2.
 */
import { describe, expect, it } from 'vitest';
import { expectedViews } from '../src/core/grading/expected';
import { gradeToViews } from '../src/core/grading/gradeToViews';
import { blockRoles } from '../src/core/grading/roles';
import { SAMPLES } from '../src/core/samples';
import { type SegKey, translate } from '../src/core/segments';
import { toViewsMessages } from '../src/ui/gradeResults';
import { rect } from './helpers';

const piece = SAMPLES.find((s) => s.key === 'step')!.exercise.piece;
const expected = expectedViews(piece);
const shape = (k: 'front' | 'top' | 'profile') => expected[k][0].shape.visible;

function sheet(parts: Array<[Iterable<SegKey>, number, number]>): Set<SegKey> {
  const out = new Set<SegKey>();
  for (const [segs, dx, dy] of parts) for (const k of translate(new Set(segs), dx, dy)) out.add(k);
  return out;
}

// European layout: plan at (1,1), front above it at (1,5), left profile to its right at (6,5).
const FRONT: [number, number] = [1, 5];
const TOP: [number, number] = [1, 1];
const LEFT: [number, number] = [6, 5];

describe('which block is which view', () => {
  it('reads a 2 × 2 square where the front view goes as a front view attempt, not as a plan', () => {
    // The case reported: only a square at the top left of the sheet.
    const g = gradeToViews(expected, new Set(rect(1, 5, 3, 7)));
    expect(g.views.top.found).toBe(false);
    expect(g.views.front.found).toBe(false);
    // It is exactly the left profile: say so, in place of "not found".
    expect(g.hints.front).toMatchObject({ pos: 'topLeft', looksLike: 'profile' });
    const msgs = toViewsMessages(g);
    expect(msgs).toContain('El dibujo de arriba a la izquierda se parece más al perfil izquierdo que al alzado.');
    expect(msgs).not.toContain('No encuentro el alzado en la hoja.');
    expect(msgs.some((m) => m.startsWith('Planta:'))).toBe(false);
  });

  it('takes an incomplete front view where the front view goes as the front view', () => {
    const front = [...translate(shape('front'), ...FRONT)].sort();
    const drawn = sheet([[front.slice(3), 0, 0], [shape('top'), ...TOP], [shape('profile'), ...LEFT]]);
    const g = gradeToViews(expected, drawn);
    expect(g.views.front.found).toBe(true);
    expect(g.views.front.missing).toHaveLength(3);
    expect(g.views.front.extra).toEqual([]);
    expect(g.views.top.correct && g.views.profile.correct).toBe(true);
    expect(g.placement.ok).toBe(true);
    expect(toViewsMessages(g)[0]).toBe('Alzado: faltan 3 líneas.');
  });

  it('takes an incomplete front view drawn alone at the top left as the front view', () => {
    const front = [...translate(shape('front'), ...FRONT)].sort();
    const g = gradeToViews(expected, new Set(front.slice(4)));
    expect(g.views.front.found).toBe(true);
    expect(g.views.front.missing).toHaveLength(4);
    expect(g.views.top.found || g.views.profile.found).toBe(false);
  });

  it('says how far a drawing where the front view goes is from it, when it matches no view', () => {
    // A lone 1 × 1 square: too little of any view.
    const g = gradeToViews(expected, new Set(rect(1, 6, 2, 7)));
    expect(g.views.front.found).toBe(false);
    expect(g.hints.front).toMatchObject({ pos: 'topLeft', looksLike: null });
    const { missing, extra } = g.hints.front!;
    expect(missing).toBeGreaterThan(0);
    const msgs = toViewsMessages(g);
    expect(msgs[0]).toMatch(/^El dibujo de arriba a la izquierda no coincide con el alzado: falta/);
    expect(msgs[0]).toContain(String(missing));
    if (extra) expect(msgs[0]).toContain(String(extra));
    expect(msgs).not.toContain('No encuentro el alzado en la hoja.');
    // The stray lines are already explained by that message.
    expect(msgs.filter((m) => m.includes('suelta'))).toEqual([]);
  });

  it('recognises a correct front view that is shifted, and reports the placement', () => {
    const drawn = sheet([[shape('front'), 2, 5], [shape('top'), ...TOP], [shape('profile'), ...LEFT]]);
    const g = gradeToViews(expected, drawn);
    expect(g.views.front.correct && g.views.top.correct && g.views.profile.correct).toBe(true);
    expect(g.placement.issues).toEqual(['top-misaligned']);
  });

  it('recognises a correct front view drawn alone anywhere on the sheet', () => {
    const g = gradeToViews(expected, sheet([[shape('front'), 4, 3]]));
    expect(g.views.front.correct).toBe(true);
    expect(g.views.top.found || g.views.profile.found).toBe(false);
    expect(toViewsMessages(g)).toContain('No encuentro la planta en la hoja.');
  });

  it('still detects the three correct views in a row', () => {
    const drawn = sheet([[shape('front'), 1, 3], [shape('top'), 5, 3], [shape('profile'), 9, 3]]);
    const g = gradeToViews(expected, drawn);
    expect(g.views.front.correct && g.views.top.correct && g.views.profile.correct).toBe(true);
    expect(g.placement.issues).toEqual(['in-row']);
    expect(g.hints).toEqual({});
  });
  // The right profile drawn instead of the left one: see rightProfile.test.ts (on this piece the
  // right profile is the left one plus a line that is a hidden edge of the left one).
});

describe('positional roles of blocks', () => {
  const box = (minX: number, minY: number, maxX: number, maxY: number) => ({ minX, minY, maxX, maxY });

  it('front at the top left, plan below, left profile to its right', () => {
    const roles = blockRoles([box(1, 5, 4, 7), box(6, 5, 8, 7), box(1, 1, 4, 3)], 'left');
    expect(roles.map((r) => r?.kind)).toEqual(['front', 'profile', 'top']);
    expect(roles.map((r) => r?.pos)).toEqual(['topLeft', 'right', 'below']);
  });

  it('with the right profile, the front view is the top block with the plan below it', () => {
    const roles = blockRoles([box(1, 5, 3, 7), box(4, 5, 7, 7), box(4, 1, 7, 3)], 'right');
    expect(roles.map((r) => r?.kind)).toEqual(['profile', 'front', 'top']);
    expect(roles[1]?.pos).toBe('topRight');
    expect(roles[0]?.pos).toBe('left');
  });

  it('a single block is the front view', () => {
    expect(blockRoles([box(3, 3, 5, 5)], 'left')).toEqual([{ kind: 'front', pos: 'topLeft' }]);
    expect(blockRoles([], 'left')).toEqual([]);
  });
});
