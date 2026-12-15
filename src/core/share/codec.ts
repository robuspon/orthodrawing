/**
 * Compact, server-less exercise encoding.
 *
 *   JSON  {"v":1,"t":title,"m":"v"|"p","s":[nx,ny,nz],"c":"0101...","h"?:1,"r"?:1,"g"?:"n"|"f","a"?:"i","w"?:1}
 *         (h: grade hidden edges; r: right profile instead of the left one;
 *         g: rotation of the piece, none or free instead of limited;
 *         a: views to 3D answered by drawing the isometric perspective;
 *         w: that perspective seen from the front-right instead of front-left;
 *         all optional, so older links stay valid)
 *   bytes [format] + deflate-raw(JSON)
 *   text  base64url(bytes)
 *
 * format 1 = plain, 2 = obfuscated (deflated bytes XOR-ed with a fixed key).
 * Views-to-3D exercises are obfuscated so the piece is not readable at a
 * glance. This is NOT a protection: anyone with the code can decode it.
 */
import { MAX_SIZE, MIN_SIZE, type Piece, countFilled, validatePiece } from '../piece';
import { isSolidShape } from '../shapes';
import { type Exercise, type ExerciseMode, MAX_TITLE_LENGTH, gradesHidden, isIsoAnswer, viewsShowHidden } from './exercise';

export const FORMAT_VERSION = 1;
const FORMAT_PLAIN = 1;
const FORMAT_OBFUSCATED = 2;
const KEY = new TextEncoder().encode('vistas-3d·eso·tecnologia');

/** Hash parameter that carries an exercise: index.html#e=<code> */
export const HASH_PREFIX = '#e=';

export type ExerciseErrorCode = 'format' | 'version' | 'title' | 'mode' | 'size' | 'cells' | 'piece' | 'empty';

export class ExerciseError extends Error {
  constructor(readonly code: ExerciseErrorCode, detail?: string) {
    super(`Invalid exercise (${code})${detail ? `: ${detail}` : ''}`);
    this.name = 'ExerciseError';
  }
}

interface Wire {
  v: number;
  t: string;
  m: 'v' | 'p';
  s: [number, number, number];
  c: string;
  h?: 0 | 1;
  r?: 0 | 1;
  g?: 'n' | 'f';
  a?: 'i';
  w?: 0 | 1;
  /** "Views to 3D": hidden edges shown in the views. */
  o?: 0 | 1;
}

// ---------- bytes helpers ----------

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const blob = new Blob([data as BlobPart]);
  const out = await new Response(blob.stream().pipeThrough(stream)).arrayBuffer();
  return new Uint8Array(out);
}

const deflate = (d: Uint8Array) => pipe(d, new CompressionStream('deflate-raw'));
const inflate = (d: Uint8Array) => pipe(d, new DecompressionStream('deflate-raw'));

function xor(d: Uint8Array): Uint8Array {
  const out = new Uint8Array(d.length);
  for (let i = 0; i < d.length; i++) out[i] = d[i] ^ KEY[i % KEY.length] ^ (i * 31) & 0xff;
  return out;
}

export function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new ExerciseError('format', 'not base64url');
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
  let bin: string;
  try {
    bin = atob(b64);
  } catch {
    throw new ExerciseError('format', 'bad base64');
  }
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

// ---------- validation ----------

/** Validates untrusted decoded JSON and builds the exercise. */
export function exerciseFromJson(data: unknown): Exercise {
  if (!data || typeof data !== 'object') throw new ExerciseError('format');
  const w = data as Partial<Wire>;
  if (w.v !== FORMAT_VERSION) throw new ExerciseError('version', String(w.v));
  if (typeof w.t !== 'string' || w.t.length > MAX_TITLE_LENGTH) throw new ExerciseError('title');
  if (w.m !== 'v' && w.m !== 'p') throw new ExerciseError('mode');
  const s = w.s;
  if (!Array.isArray(s) || s.length !== 3 || !s.every((n) => Number.isInteger(n) && n >= MIN_SIZE && n <= MAX_SIZE)) {
    throw new ExerciseError('size');
  }
  const [nx, ny, nz] = s;
  if (typeof w.c !== 'string' || w.c.length !== nx * ny * nz || !/^[0-9]*$/.test(w.c)) throw new ExerciseError('cells');
  const cells = Uint8Array.from(w.c, (ch) => Number(ch));
  if (!cells.every((v) => v === 0 || isSolidShape(v))) throw new ExerciseError('cells');
  const piece: Piece = { nx, ny, nz, cells };
  if (validatePiece(piece).length) throw new ExerciseError('piece');
  if (countFilled(piece) === 0) throw new ExerciseError('empty');
  if (w.h !== undefined && w.h !== 0 && w.h !== 1) throw new ExerciseError('format', 'bad hidden flag');
  if (w.r !== undefined && w.r !== 0 && w.r !== 1) throw new ExerciseError('format', 'bad profile flag');
  if (w.g !== undefined && w.g !== 'n' && w.g !== 'f') throw new ExerciseError('format', 'bad rotation flag');
  if (w.a !== undefined && w.a !== 'i') throw new ExerciseError('format', 'bad answer flag');
  if (w.w !== undefined && w.w !== 0 && w.w !== 1) throw new ExerciseError('format', 'bad perspective flag');
  if (w.o !== undefined && w.o !== 0 && w.o !== 1) throw new ExerciseError('format', 'bad views hidden flag');
  const mode: ExerciseMode = w.m === 'v' ? 'toViews' : 'toPiece';
  const ex: Exercise = { title: w.t.trim(), mode, piece };
  const iso = mode === 'toPiece' && w.a === 'i';
  if (iso) ex.answer = 'iso';
  if ((mode === 'toViews' || iso) && w.h === 1) ex.gradeHidden = true;
  if (w.r === 1) ex.profileSide = 'right';
  if (mode === 'toViews' && w.g) ex.rotation = w.g === 'n' ? 'none' : 'free';
  if (iso && w.w === 1) ex.isoSide = 'right';
  if (mode === 'toPiece' && w.o === 1) ex.viewsHidden = true;
  return ex;
}

export function exerciseToJson(e: Exercise): Wire {
  const w: Wire = {
    v: FORMAT_VERSION,
    t: e.title,
    m: e.mode === 'toViews' ? 'v' : 'p',
    s: [e.piece.nx, e.piece.ny, e.piece.nz],
    c: Array.from(e.piece.cells, (v) => String(v)).join(''),
  };
  if (gradesHidden(e)) w.h = 1;
  if (e.profileSide === 'right') w.r = 1;
  if (e.mode === 'toViews' && e.rotation === 'none') w.g = 'n';
  if (e.mode === 'toViews' && e.rotation === 'free') w.g = 'f';
  if (isIsoAnswer(e)) {
    w.a = 'i';
    if (e.isoSide === 'right') w.w = 1;
  }
  if (viewsShowHidden(e)) w.o = 1;
  return w;
}

// ---------- encode / decode ----------

export async function encodeExercise(e: Exercise): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(exerciseToJson(e)));
  const packed = await deflate(json);
  const obfuscate = e.mode === 'toPiece';
  const body = obfuscate ? xor(packed) : packed;
  const bytes = new Uint8Array(body.length + 1);
  bytes[0] = obfuscate ? FORMAT_OBFUSCATED : FORMAT_PLAIN;
  bytes.set(body, 1);
  return toBase64Url(bytes);
}

export async function decodeExercise(code: string): Promise<Exercise> {
  const bytes = fromBase64Url(code.trim());
  if (bytes.length < 2) throw new ExerciseError('format', 'too short');
  const format = bytes[0];
  if (format !== FORMAT_PLAIN && format !== FORMAT_OBFUSCATED) throw new ExerciseError('format', `format ${format}`);
  const body = format === FORMAT_OBFUSCATED ? xor(bytes.subarray(1)) : bytes.subarray(1);
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(await inflate(body));
  } catch {
    throw new ExerciseError('format', 'cannot inflate');
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ExerciseError('format', 'bad JSON');
  }
  return exerciseFromJson(data);
}

/** Extracts the exercise code from a full link, a hash, or a bare code. */
export function codeFromLink(input: string): string {
  const s = input.trim();
  const i = s.indexOf(HASH_PREFIX);
  if (i >= 0) return s.slice(i + HASH_PREFIX.length);
  return s.startsWith('#') ? s.slice(1) : s;
}

// ---------- file ----------

export const FILE_APP_ID = 'vistas3d';

export interface ExerciseFile {
  app: typeof FILE_APP_ID;
  version: number;
  title: string;
  code: string;
}

export async function exerciseToFile(e: Exercise): Promise<string> {
  const file: ExerciseFile = { app: FILE_APP_ID, version: FORMAT_VERSION, title: e.title, code: await encodeExercise(e) };
  return JSON.stringify(file, null, 2);
}

export async function exerciseFromFile(text: string): Promise<Exercise> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ExerciseError('format', 'file is not JSON');
  }
  const f = data as Partial<ExerciseFile>;
  if (!f || f.app !== FILE_APP_ID || typeof f.code !== 'string') throw new ExerciseError('format', 'not an exercise file');
  return decodeExercise(f.code);
}

/** Safe file name part: lowercase letters (any script, Latin without accents), digits and underscores. */
export function slug(text: string, fallback = 'ejercicio'): string {
  const s = text
    .normalize('NFD')
    // Drop accents from Latin letters only (Cyrillic й, ё must keep theirs).
    .replace(/([a-zA-Z])[\u0300-\u036f]+/g, '$1')
    .normalize('NFC')
    .replace(/[ºª]/g, '') // ordinal indicators (3.º) count as letters
    .toLowerCase()
    // Letters and digits of any script stay: file systems and browsers accept them.
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '_')
    .replace(/^_+|_+$/g, '');
  return Array.from(s).slice(0, 40).join('').replace(/_+$/, '') || fallback;
}
