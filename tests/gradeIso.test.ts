import { describe, expect, it } from 'vitest';
import { type Drawing, type DrawnLines, ISO_SHEET_MARGIN, addStroke, createDrawing, drawnLines, isoSheetSizeFor, snapPoints } from '../src/core/drawing';
import { expectedIso, gradeIso, voteIsoTranslations } from '../src/core/grading/gradeIso';
import { FINE, type IsoSet, decomposeIso, fromFine, isoLines, sheetOffset, translateIso } from '../src/core/iso/isoLattice';
import { cropToContent, pieceFrom } from '../src/core/piece';
import { SAMPLES } from '../src/core/samples';
import { Shape } from '../src/core/shapes';

type N = [number, number];

const L = pieceFrom([3, 2, 2], [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0], [0, 1, 1], [2, 0, 1, Shape.WedgeXPos]]);
const bar = pieceFrom([2, 1, 1], [[0, 0, 0], [1, 0, 0]]);

const lines = (solid: Iterable<string>, dashed: Iterable<string> = []): DrawnLines => ({ solid: new Set(solid), dashed: new Set(dashed) });
const shift = (s: IsoSet, dp: number, dq: number) => translateIso(s, dp * FINE, dq * FINE);
const pieces = (...ls: Array<[N, N]>) => ls.flatMap(([a, b]) => decomposeIso(a, b)!);

describe('isometric grading: placement and line types', () => {
  const exp = expectedIso(L, 'left');

  it('accepts the perspective drawn anywhere on the sheet', () => {
    const g = gradeIso(exp, lines(shift(exp.view.visible, 3, 5)));
    expect(g.correct).toBe(true);
    expect(g.offset).toEqual([3 * FINE, 5 * FINE]);
    expect(g.extra).toEqual([]);
  });

  it('votes the right translation first', () => {
    expect(voteIsoTranslations(exp.view.visible, shift(exp.view.visible, -2, 1))[0]).toEqual([-2 * FINE, FINE]);
  });

  it('reports a missing line and an extra one', () => {
    const drawn = new Set(shift(exp.view.visible, 2, 2));
    const gone = isoLines(drawn)[0];
    const goneKeys = decomposeIso(fromFine(gone.from), fromFine(gone.to))!;
    for (const k of goneKeys) drawn.delete(k);
    const stray = pieces([[0, 0], [0, 1]]);
    const g = gradeIso(exp, lines([...drawn, ...stray]));
    expect(g.correct).toBe(false);
    expect(g.missing).toEqual([...goneKeys].sort());
    expect(g.extra).toEqual([...stray].sort());
  });

  it('hidden edges are optional, of any type, when not graded', () => {
    const solid = shift(exp.view.visible, 2, 2);
    const hidden = [...shift(exp.view.hidden, 2, 2)];
    expect(gradeIso(exp, lines(solid, hidden)).correct).toBe(true);
    const g = gradeIso(exp, lines([...solid, ...hidden]));
    expect(g.correct).toBe(true);
    expect(g.hiddenDrawn.length).toBe(hidden.length);
  });

  it('hidden edges must be drawn dashed when graded', () => {
    const solid = shift(exp.view.visible, 2, 2);
    const hidden = [...shift(exp.view.hidden, 2, 2)];
    expect(gradeIso(exp, lines(solid, hidden), { gradeHidden: true }).correct).toBe(true);
    const missing = gradeIso(exp, lines(solid), { gradeHidden: true });
    expect(missing.correct).toBe(false);
    expect(missing.missingHidden.length).toBe(hidden.length);
    const asSolid = gradeIso(exp, lines([...solid, ...hidden]), { gradeHidden: true });
    expect(asSolid.wrongStyle.length).toBe(hidden.length);
    expect(asSolid.extra).toEqual([]);
  });

  it('a visible edge drawn dashed has the wrong line type', () => {
    const solid = [...shift(exp.view.visible, 2, 2)];
    const line = isoLines(solid)[0];
    const keys = decomposeIso(fromFine(line.from), fromFine(line.to))!;
    const g = gradeIso(exp, lines(solid.filter((k) => !keys.includes(k)), keys));
    expect(g.correct).toBe(false);
    expect(g.wrongStyle).toEqual([...keys].sort());
    expect(g.missing).toEqual([]);
  });

  it('an empty drawing is not correct', () => {
    const g = gradeIso(exp, lines([]));
    expect(g.empty).toBe(true);
    expect(g.correct).toBe(false);
  });
});

describe('isometric grading: typical mistakes', () => {
  it('names the joints between blocks on a flat face', () => {
    const exp = expectedIso(bar, 'left');
    // Front face joint (1,0,0)-(1,0,1) → (1,0)-(2,1); top joint (1,0,1)-(1,1,1) → (2,1)-(2,2).
    const joints = pieces([[1, 0], [2, 1]], [[2, 1], [2, 2]]);
    const g = gradeIso(exp, lines([...exp.view.visible, ...joints]));
    expect(g.correct).toBe(false);
    expect(g.extra).toEqual([...joints].sort());
    expect(g.joints).toEqual([...joints].sort());
    // A stray line elsewhere is extra, but not a joint.
    const stray = pieces([[5, 5], [6, 5]]);
    expect(gradeIso(exp, lines([...exp.view.visible, ...stray])).joints).toEqual([]);
  });

  it('recognises the perspective seen from the other side', () => {
    const exp = expectedIso(L, 'left');
    const g = gradeIso(exp, lines(shift(exp.otherView.visible, 1, 4)));
    expect(g.variant).toBe('other-side');
    expect(g.correct).toBe(false);
  });

  it('does not name the other side for a symmetric piece', () => {
    const exp = expectedIso(pieceFrom([1, 1, 1], [[0, 0, 0]]), 'left');
    const g = gradeIso(exp, lines(exp.view.visible));
    expect(g.variant).toBe('plain');
    expect(g.correct).toBe(true);
  });
});

describe('isometric grading: end to end on the sheet', () => {
  /** Draws every expected line with the sheet's own rules, as a student would. */
  function drawSolution(view: { visible: IsoSet; hidden: IsoSet }, d: Drawing, withHidden: boolean): Drawing {
    const off = sheetOffset([...view.visible, ...view.hidden], ISO_SHEET_MARGIN)!;
    const todo: Array<[IsoSet, boolean]> = [[view.visible, false]];
    if (withHidden) todo.push([view.hidden, true]);
    for (const [set, dashed] of todo)
      for (const l of isoLines(translateIso(set, off[0], off[1]))) {
        const r = addStroke(d, fromFine(l.from), fromFine(l.to), dashed);
        if (!r.ok) throw new Error(`Cannot draw ${l.from} → ${l.to} (${l.dir}): ${r.problem}`);
        d = r.drawing;
      }
    return d;
  }

  for (const sample of SAMPLES)
    for (const side of ['left', 'right'] as const)
      it(`${sample.key}, from the ${side}: the solution can be drawn and is correct`, () => {
        const piece = cropToContent(sample.exercise.piece);
        const { width, height } = isoSheetSizeFor(piece);
        const exp = expectedIso(piece, side);
        const d = drawSolution(exp.view, createDrawing(width, height, 'iso'), true);
        expect(gradeIso(exp, drawnLines(d), { gradeHidden: true }).correct).toBe(true);
        expect(gradeIso(exp, drawnLines(d)).correct).toBe(true);
        // Ends between grid nodes are crossings the sheet offers for snapping.
        const offered = new Set(snapPoints(d).map((n) => n.join(',')));
        for (const l of isoLines(drawnLines(d).solid))
          for (const end of [l.from, l.to])
            if (end[0] % FINE !== 0 || end[1] % FINE !== 0) expect(offered.has(fromFine(end).join(','))).toBe(true);
      });

  it('an edge hidden only in part is drawn up to the crossing', () => {
    // Same piece as in isoView.test.ts: the visible part ends at (1.5, 1).
    const piece = pieceFrom([2, 2, 1], [[0, 0, 0, Shape.WedgeYPos], [1, 0, 0, Shape.WedgeYNeg]]);
    const exp = expectedIso(piece, 'left');
    const { width, height } = isoSheetSizeFor(piece);
    const d = drawSolution(exp.view, createDrawing(width, height, 'iso'), false);
    expect(gradeIso(exp, drawnLines(d)).correct).toBe(true);
    expect(isoLines(drawnLines(d).solid).some((l) => l.from[0] % FINE !== 0 || l.to[0] % FINE !== 0)).toBe(true);
  });
});
