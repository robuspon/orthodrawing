/**
 * Built-in sample exercises, by increasing difficulty (with and without wedges).
 * The last ones are "views to 3D" answered by drawing the isometric perspective.
 */
import { type Cell, pieceFrom } from './piece';
import { Shape, type SolidShapeId } from './shapes';
import type { Exercise } from './share/exercise';

export type SampleKey = 'step' | 'lColumn' | 'ramp' | 'hut' | 'support' | 'cornerStairs' | 'rampBlock';

export interface Sample {
  level: number;
  /** Key of the translated title (the UI shows that one); exercise.title is the Spanish one. */
  key: SampleKey;
  exercise: Exercise;
}

type C = readonly [number, number, number, SolidShapeId?];

/** All cells of a box [x0,x1) × [y0,y1) × [z0,z1). */
function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, s: SolidShapeId = Shape.Cube): C[] {
  const out: C[] = [];
  for (let z = z0; z < z1; z++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) out.push([x, y, z, s]);
  return out;
}

const without = (cells: C[], ...holes: Cell[]) =>
  cells.filter(([x, y, z]) => !holes.some((h) => h[0] === x && h[1] === y && h[2] === z));

export const SAMPLES: Sample[] = [
  {
    level: 1,
    key: 'step',
    exercise: {
      title: 'Escalón',
      mode: 'toViews',
      // 3 × 2 base with a 1 × 2 step on the left.
      piece: pieceFrom([3, 2, 2], [...box(0, 3, 0, 2, 0, 1), ...box(0, 1, 0, 2, 1, 2)]),
    },
  },
  {
    level: 2,
    key: 'lColumn',
    exercise: {
      title: 'Pieza en L con columna',
      mode: 'toPiece',
      // L-shaped base seen from above, with a column at the back-left corner.
      piece: pieceFrom([3, 3, 3], [...box(0, 3, 0, 1, 0, 1), ...box(0, 1, 1, 3, 0, 1), ...box(0, 1, 2, 3, 1, 3)]),
    },
  },
  {
    level: 3,
    key: 'ramp',
    exercise: {
      title: 'Rampa',
      mode: 'toViews',
      // 3 × 2 base; on top, a 1 × 2 block on the left and a ramp going down to the right.
      piece: pieceFrom([3, 2, 2], [...box(0, 3, 0, 2, 0, 1), ...box(0, 1, 0, 2, 1, 2), ...box(1, 2, 0, 2, 1, 2, Shape.WedgeXNeg)]),
    },
  },
  {
    level: 4,
    key: 'hut',
    exercise: {
      title: 'Caseta con tejado',
      mode: 'toPiece',
      // 2 × 3 body with a two-slope roof (ridge along the depth).
      piece: pieceFrom([2, 3, 2], [
        ...box(0, 2, 0, 3, 0, 1),
        ...box(0, 1, 0, 3, 1, 2, Shape.WedgeXPos),
        ...box(1, 2, 0, 3, 1, 2, Shape.WedgeXNeg),
      ]),
    },
  },
  {
    level: 5,
    key: 'support',
    exercise: {
      title: 'Soporte con hueco y rampas',
      mode: 'toViews',
      // 4 × 3 × 3: front recess at the bottom, a back wall with a ramp rising towards it,
      // and a small ramp on the right, rising towards the front.
      piece: pieceFrom([4, 3, 3], [
        ...without(box(0, 4, 0, 3, 0, 1), [1, 0, 0], [2, 0, 0]),
        ...box(0, 4, 0, 3, 1, 2),
        ...box(0, 3, 2, 3, 2, 3),
        ...box(0, 3, 1, 2, 2, 3, Shape.WedgeYPos),
        [3, 2, 2, Shape.WedgeYNeg],
      ]),
    },
  },
  {
    level: 6,
    key: 'cornerStairs',
    exercise: {
      title: 'Escalera en esquina',
      mode: 'toPiece',
      answer: 'iso',
      // 3 × 3 base with two steps rising towards the back-left corner.
      piece: pieceFrom([3, 3, 3], [...box(0, 3, 0, 3, 0, 1), ...box(0, 2, 1, 3, 1, 2), ...box(0, 1, 2, 3, 2, 3)]),
    },
  },
  {
    level: 7,
    key: 'rampBlock',
    exercise: {
      title: 'Bloque con rampas',
      mode: 'toPiece',
      answer: 'iso',
      profileSide: 'right',
      isoSide: 'right',
      viewsHidden: true,
      // 4 × 2 base and a back wall; in front of the wall, two ramps rising towards it
      // (along the depth, so neither is seen edge-on from the front-right).
      piece: pieceFrom([4, 2, 2], [...box(0, 4, 0, 2, 0, 1), ...box(0, 4, 1, 2, 1, 2), ...box(1, 3, 0, 1, 1, 2, Shape.WedgeYPos)]),
    },
  },
];
