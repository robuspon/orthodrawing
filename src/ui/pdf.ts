/**
 * A4 PDF report generated in the browser (jsPDF). Drawings are vector lines,
 * the piece is a JPEG capture of the Three.js canvas. Nothing leaves the
 * browser: the file is saved locally.
 */
import { jsPDF } from 'jspdf';
import { FINE, type IsoKey, type IsoLine, isoLines, isoToScreen } from '../core/iso/isoLattice';
import { ISO } from '../core/lattice';
import type { Piece } from '../core/piece';
import { slug } from '../core/share/codec';
import type { ExerciseMode } from '../core/share/exercise';
import { type ProfileSide, VIEW_KINDS, type Views } from '../core/views';
import { type SegKey, segEndpoints } from '../core/segments';
import { lang, t } from '../i18n';
import type { IsoMarks, Marks, SummaryItem } from './gradeResults';
import { europeanLayout } from './viewSheet';

export interface PdfCommon {
  exerciseTitle: string;
  mode: ExerciseMode;
  profileSide: ProfileSide;
  studentName: string;
  group: string;
  date: Date;
  corrections: number;
  /** "Views to 3D" answered with the isometric perspective (named in the exercise type). */
  answerIso?: boolean;
  /** JPEG data URL of the isometric view, and its pixel size. */
  isoImage?: { url: string; width: number; height: number };
  /** Without a piece to capture (isometric answers): the views of the exercise, drawn instead. */
  /** `showHidden`: the exercise shows hidden edges in its views. */
  targetViews?: { piece: Pick<Piece, 'nx' | 'ny' | 'nz'>; views: Views; showHidden?: boolean };
  summary: SummaryItem[];
  messages: string[];
}

export interface PdfLines {
  solid: Iterable<SegKey>;
  dashed: Iterable<SegKey>;
}

export interface PdfSheet {
  width: number;
  height: number;
  drawn: PdfLines;
  marks: Marks;
  /** Hidden edges are graded (shown in the title and the legend). */
  gradeHidden: boolean;
}

export interface PdfIsoSheet {
  /** Sheet size in sheet units (see lattice.ts). */
  width: number;
  height: number;
  drawn: { solid: Iterable<IsoKey>; dashed: Iterable<IsoKey> };
  marks: IsoMarks;
  gradeHidden: boolean;
}

export interface PdfCompareRow {
  label: string;
  ok: boolean;
  target: Iterable<SegKey>;
  student: Iterable<SegKey>;
  extra: Iterable<SegKey>;
  missing: Iterable<SegKey>;
  /** Hidden edges, when the exercise shows them in its views. */
  targetHidden?: Iterable<SegKey>;
  studentHidden?: Iterable<SegKey>;
  extraHidden?: Iterable<SegKey>;
  missingHidden?: Iterable<SegKey>;
}

const PAGE_W = 210;
const PAGE_H = 297;
const M = 15;
const RED: [number, number, number] = [220, 38, 38];
const ORANGE: [number, number, number] = [234, 88, 12];
const ORANGE_BAND: [number, number, number] = [253, 214, 180];
const GREEN: [number, number, number] = [22, 101, 52];
const INK: [number, number, number] = [15, 23, 42];
const MUTED: [number, number, number] = [100, 116, 139];

/** Typographic characters the standard fonts lack, swapped for plain ones. */
function plainPunctuation(s: string): string {
  return s.replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...');
}

/** Standard PDF fonts only cover Latin-1: replace anything else. */
export function pdfText(s: string): string {
  return plainPunctuation(s).replace(/[^\u0000-ÿ]/g, '?');
}

/** True if the text needs characters beyond Latin-1 (Cyrillic, Arabic, Chinese…). */
export function needsRaster(s: string): boolean {
  return /[^\u0000-ÿ]/.test(plainPunctuation(s));
}

// ---------- text ----------
// Latin-1 text is written with the standard Helvetica font. Anything else
// (Russian, Arabic, Chinese, or a name in another script) is drawn on a canvas
// with the system fonts, which also handle Arabic shaping and right-to-left,
// and placed as an image. Without a canvas (tests) it falls back to pdfText.

const PT_TO_MM = 25.4 / 72;
/** Canvas pixels per point of font size (resolution of rasterised text). */
const RASTER_SCALE = 8;

let measureCtx: CanvasRenderingContext2D | null | undefined;
function canvasCtx(): CanvasRenderingContext2D | null {
  if (measureCtx === undefined) {
    try {
      measureCtx = document.createElement('canvas').getContext('2d');
    } catch {
      measureCtx = null;
    }
  }
  return measureCtx;
}

function cssFont(doc: jsPDF): string {
  const bold = doc.getFont().fontStyle === 'bold';
  return `${bold ? 'bold ' : ''}${doc.getFontSize() * RASTER_SCALE}px system-ui, "Segoe UI", "Noto Sans", "PingFang SC", "Microsoft YaHei", sans-serif`;
}

const raster = (s: string) => needsRaster(s) && canvasCtx() !== null;

function textWidth(doc: jsPDF, s: string): number {
  if (!raster(s)) return doc.getTextWidth(pdfText(s));
  const ctx = canvasCtx()!;
  ctx.font = cssFont(doc);
  return (ctx.measureText(s).width / RASTER_SCALE) * PT_TO_MM;
}

/** Writes one line with its baseline at y (like doc.text), in the current font, size and colour. */
function write(doc: jsPDF, s: string, x: number, y: number, align: 'left' | 'center' = 'left'): void {
  if (!raster(s)) {
    doc.text(pdfText(s), x, y, { align });
    return;
  }
  const font = cssFont(doc);
  const m = canvasCtx()!;
  m.font = font;
  const metrics = m.measureText(s);
  const size = doc.getFontSize() * RASTER_SCALE;
  const ascent = Math.ceil(metrics.fontBoundingBoxAscent || size * 0.95);
  const descent = Math.ceil(metrics.fontBoundingBoxDescent || size * 0.3);
  const w = Math.max(1, Math.ceil(metrics.width));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = ascent + descent;
  const ctx = canvas.getContext('2d')!;
  ctx.font = font;
  ctx.fillStyle = doc.getTextColor();
  const rtl = /[\u0590-\u08ff]/.test(s);
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = rtl ? 'right' : 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, rtl ? w : 0, ascent);
  const k = PT_TO_MM / RASTER_SCALE;
  const wMm = w * k;
  const left = align === 'center' ? x - wMm / 2 : x;
  doc.addImage(canvas.toDataURL('image/png'), 'PNG', left, y - ascent * k, wMm, canvas.height * k);
}

/** Splits text into lines no wider than maxW (by words, or by characters for scripts without spaces). */
function wrap(doc: jsPDF, s: string, maxW: number): string[] {
  if (!raster(s)) return doc.splitTextToSize(pdfText(s), maxW) as string[];
  const tokens = /\s/.test(s) ? s.split(/(\s+)/) : [...s];
  const lines: string[] = [];
  let line = '';
  for (const tok of tokens) {
    const next = line + tok;
    if (line.trim() && textWidth(doc, next) > maxW) {
      lines.push(line.trimEnd());
      line = tok.trimStart();
    } else line = next;
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}

/** Writes lines with the same spacing jsPDF uses for multi-line text. */
function writeLines(doc: jsPDF, lines: string[], x: number, y: number): void {
  const step = doc.getFontSize() * doc.getLineHeightFactor() * PT_TO_MM;
  lines.forEach((l, i) => write(doc, l, x, y + i * step));
}

/** File name in the active language, e.g. vistas_escalon_lucia_nunez.pdf or виды_ступенька_иван_петров.pdf. */
export function pdfFileName(title: string, name: string): string {
  return `${t.files.pdfPrefix}_${slug(title, t.files.exercise)}_${slug(name, t.files.student)}.pdf`;
}

function formatDate(d: Date): string {
  return d.toLocaleString(lang.locale, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Vector check mark or cross, for the summary (not colour alone). */
function statusIcon(doc: jsPDF, x: number, y: number, ok: boolean): void {
  doc.setLineCap('round');
  doc.setLineWidth(0.7);
  if (ok) {
    doc.setDrawColor(...GREEN);
    doc.lines([[1.2, 1.4], [2.6, -3.2]], x, y - 0.6);
  } else {
    doc.setDrawColor(...RED);
    doc.line(x, y - 2.6, x + 2.8, y + 0.2);
    doc.line(x + 2.8, y - 2.6, x, y + 0.2);
  }
}

interface Frame {
  x: number;
  y: number;
  unit: number;
  /** Height of the drawing in units (v axis points up). */
  hUnits: number;
  minX: number;
  minY: number;
}

const px = (f: Frame, u: number) => f.x + (u - f.minX) * f.unit;
const py = (f: Frame, v: number) => f.y + (f.hUnits - (v - f.minY)) * f.unit;

function drawSegs(doc: jsPDF, f: Frame, segs: Iterable<SegKey>): void {
  for (const k of segs) {
    const [a, b] = segEndpoints(k);
    doc.line(px(f, a[0]), py(f, a[1]), px(f, b[0]), py(f, b[1]));
  }
}

function drawDots(doc: jsPDF, f: Frame, wUnits: number): void {
  doc.setFillColor(176, 186, 200);
  for (let v = 0; v <= f.hUnits; v++)
    for (let u = 0; u <= wUnits; u++) doc.circle(px(f, u + f.minX), py(f, v + f.minY), Math.max(0.18, f.unit * 0.035), 'F');
}

/** Dashed unit segments, each with its own symmetric dash pattern (like on screen). */
function drawDashed(doc: jsPDF, f: Frame, segs: Iterable<SegKey>): void {
  const d = f.unit * 0.25;
  doc.setLineDashPattern([d, d], d / 2);
  drawSegs(doc, f, segs);
  doc.setLineDashPattern([], 0);
}

const NO_MARKS: Marks = { extra: [], missing: [], missingHidden: [], wrongStyle: [] };

function drawMarked(doc: jsPDF, f: Frame, drawn: PdfLines, marks: Marks, target?: Iterable<SegKey>): void {
  doc.setLineCap('round');
  if (target) {
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(Math.max(1.2, f.unit * 0.22));
    drawSegs(doc, f, target);
  }
  doc.setDrawColor(...INK);
  doc.setLineWidth(Math.max(0.45, f.unit * 0.07));
  drawSegs(doc, f, drawn.solid);
  drawDashed(doc, f, drawn.dashed);
  // Missing: light orange band with the expected line type along its centre.
  doc.setDrawColor(...ORANGE_BAND);
  doc.setLineWidth(Math.max(1.2, f.unit * 0.24));
  drawSegs(doc, f, [...marks.missing, ...marks.missingHidden]);
  doc.setDrawColor(...ORANGE);
  doc.setLineWidth(Math.max(0.4, f.unit * 0.06));
  drawSegs(doc, f, marks.missing);
  drawDashed(doc, f, marks.missingHidden);
  doc.setDrawColor(...RED);
  doc.setLineWidth(Math.max(1, f.unit * 0.18));
  drawSegs(doc, f, [...marks.extra, ...marks.wrongStyle]);
  // White cross (extra) or ring (wrong line type) on each segment: not colour alone.
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(Math.max(0.25, f.unit * 0.04));
  const r = Math.max(0.5, f.unit * 0.1);
  const mid = (k: SegKey): [number, number] => {
    const [a, b] = segEndpoints(k);
    return [px(f, (a[0] + b[0]) / 2), py(f, (a[1] + b[1]) / 2)];
  };
  for (const k of marks.extra) {
    const [mx, my] = mid(k);
    doc.line(mx - r, my - r, mx + r, my + r);
    doc.line(mx + r, my - r, mx - r, my + r);
  }
  for (const k of marks.wrongStyle) {
    const [mx, my] = mid(k);
    doc.circle(mx, my, r, 'S');
  }
}

function legend(doc: jsPDF, x: number, y: number, opts: { wrongStyle?: boolean; missingHidden?: boolean } = {}): void {
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  const items: Array<[keyof Marks, string]> = [['extra', t.pdf.legendExtra]];
  if (opts.wrongStyle) items.push(['wrongStyle', t.pdf.legendWrongStyle]);
  items.push(['missing', t.pdf.legendMissing]);
  if (opts.missingHidden) items.push(['missingHidden', t.pdf.legendMissingHidden]);
  const f: Frame = { x, y: y - 1, unit: 6, hUnits: 0, minX: 0, minY: 0 };
  let cx = x;
  for (const [kind, text] of items) {
    const marks: Marks = { ...NO_MARKS, [kind]: ['0,0,h'] };
    drawMarked(doc, { ...f, x: cx, y: y - 1 }, { solid: [], dashed: [] }, marks);
    write(doc, text, cx + 8, y);
    cx += 12 + textWidth(doc, text);
  }
}

/** Header, piece image and summary. Returns the y where the drawing area starts. */
function header(doc: jsPDF, c: PdfCommon): number {
  doc.setTextColor(...MUTED);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  write(doc, t.appTitle, M, M);
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  const titleLines = wrap(doc, c.exerciseTitle, PAGE_W - 2 * M);
  writeLines(doc, titleLines, M, M + 8);
  let y = M + 8 + titleLines.length * 6.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const modeName = c.mode === 'toViews' ? t.exercise.modeToViews : t.exercise.modeToPiece;
  // Drawing exercises also say which profile was asked for; isometric answers say so.
  const mode = c.mode === 'toViews' ? `${modeName} · ${t.views[c.profileSide]}` : c.answerIso ? `${modeName} · ${t.exercise.isoBadge}` : modeName;
  const rows: Array<[string, string]> = [
    [t.pdf.student, c.studentName || '-'],
    [t.pdf.group, c.group || '-'],
    [t.pdf.type, mode],
    [t.pdf.date, formatDate(c.date)],
    [t.pdf.corrections, String(c.corrections)],
  ];
  doc.setFont('helvetica', 'bold');
  const keyW = Math.max(34, ...rows.map(([k]) => textWidth(doc, `${k}:`) + 4));
  for (const [k, v] of rows) {
    doc.setFont('helvetica', 'bold');
    write(doc, `${k}:`, M, y);
    doc.setFont('helvetica', 'normal');
    write(doc, v, M + keyW, y);
    y += 5.2;
  }
  y += 1;
  doc.setDrawColor(214, 221, 230);
  doc.setLineWidth(0.3);
  doc.line(M, y, PAGE_W - M, y);
  y += 5;

  // Piece image (left) and results (right).
  const imgW = 82;
  const imgH = c.isoImage ? (imgW * c.isoImage.height) / c.isoImage.width : (imgW * 7) / 9;
  if (c.isoImage) doc.addImage(c.isoImage.url, c.isoImage.url.startsWith('data:image/png') ? 'PNG' : 'JPEG', M, y, imgW, imgH);
  else if (c.targetViews) drawTargetViews(doc, c.targetViews, M, y, imgW, imgH);
  doc.setDrawColor(214, 221, 230);
  doc.rect(M, y, imgW, imgH);

  const rx = M + imgW + 8;
  const rw = PAGE_W - M - rx;
  let ry = y + 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  write(doc, t.pdf.result, rx, ry);
  ry += 7;
  doc.setFontSize(10);
  for (const it of c.summary) {
    statusIcon(doc, rx, ry, it.ok);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...(it.ok ? GREEN : RED));
    write(doc, `${it.label}: ${it.ok ? t.grade.ok : t.grade.wrong}`, rx + 5, ry);
    ry += 6;
  }
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  ry += 1;
  for (const m of c.messages) {
    const lines = wrap(doc, `- ${m}`, rw);
    writeLines(doc, lines, rx, ry);
    ry += lines.length * 4 + 1;
  }
  return Math.max(y + imgH, ry) + 8;
}

/** The three views of the exercise in the European layout, fitted in a box, with a caption. */
function drawTargetViews(doc: jsPDF, tv: NonNullable<PdfCommon['targetViews']>, x: number, y: number, w: number, h: number): void {
  const side = tv.views.profile.projection as ProfileSide;
  const lay = europeanLayout(tv.piece, side);
  const pad = 6;
  const pos = fit(x + pad, y + pad, w - 2 * pad, h - 2 * pad - 4, lay.width, lay.height, 8);
  const f: Frame = { x: pos.x, y: pos.y, unit: pos.unit, hUnits: lay.height, minX: 0, minY: 0 };
  doc.setDrawColor(...INK);
  doc.setLineCap('round');
  doc.setLineWidth(Math.max(0.35, pos.unit * 0.06));
  for (const kind of VIEW_KINDS) {
    const [ox, oy] = lay.origins[kind];
    for (const k of tv.views[kind].visible) {
      const [a, b] = segEndpoints(k);
      doc.line(px(f, a[0] + ox), py(f, a[1] + oy), px(f, b[0] + ox), py(f, b[1] + oy));
    }
    if (tv.showHidden) drawDashed(doc, { ...f, minX: -ox, minY: -oy }, tv.views[kind].hidden);
  }
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  write(doc, t.pdf.targetViews, x + w / 2, y + h - 2.5, 'center');
  doc.setTextColor(...INK);
}

function sectionTitle(doc: jsPDF, text: string, y: number): void {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...INK);
  write(doc, text, M, y);
}

/** Fits a w×h (units) drawing in a box, centred horizontally. */
function fit(x: number, y: number, boxW: number, boxH: number, w: number, h: number, maxUnit = 12): { x: number; y: number; unit: number } {
  const unit = Math.min(boxW / w, boxH / h, maxUnit);
  return { x: x + (boxW - w * unit) / 2, y, unit };
}

export function buildToViewsPdf(c: PdfCommon, sheet: PdfSheet): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  let y = header(doc, c);
  sectionTitle(doc, sheet.gradeHidden ? `${t.pdf.drawing} · ${t.pdf.hiddenGraded}` : t.pdf.drawing, y);
  y += 4;
  const bottom = PAGE_H - M - 8;
  const pos = fit(M, y, PAGE_W - 2 * M, bottom - y, sheet.width, sheet.height);
  const f: Frame = { x: pos.x, y: pos.y, unit: pos.unit, hUnits: sheet.height, minX: 0, minY: 0 };
  drawDots(doc, f, sheet.width);
  drawMarked(doc, f, sheet.drawn, sheet.marks);
  legend(doc, M, PAGE_H - M, { wrongStyle: sheet.marks.wrongStyle.length > 0, missingHidden: sheet.gradeHidden });
  return doc;
}

function bounds(segs: SegKey[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = 0, minY = 0, maxX = 1, maxY = 1;
  for (const k of segs)
    for (const [x, yv] of segEndpoints(k)) {
      minX = Math.min(minX, x); minY = Math.min(minY, yv); maxX = Math.max(maxX, x); maxY = Math.max(maxY, yv);
    }
  return { minX, minY, maxX, maxY };
}

export function buildToPiecePdf(c: PdfCommon, rows: PdfCompareRow[]): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  let y = header(doc, c);
  sectionTitle(doc, t.pdf.compare, y);
  y += 3;
  const bottom = PAGE_H - M - 8;
  const rowH = (bottom - y) / rows.length;
  const colW = (PAGE_W - 2 * M - 10) / 2;
  for (const r of rows) {
    const target = [...r.target];
    const student = [...r.student];
    const targetHidden = [...(r.targetHidden ?? [])];
    const studentHidden = [...(r.studentHidden ?? [])];
    const b = bounds([...target, ...student, ...targetHidden, ...studentHidden]);
    const w = b.maxX - b.minX;
    const h = b.maxY - b.minY;
    doc.setFontSize(10);
    statusIcon(doc, M, y + 5, r.ok);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...(r.ok ? GREEN : RED));
    write(doc, `${r.label}: ${r.ok ? t.grade.ok : t.grade.wrong}`, M + 5, y + 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    write(doc, t.toPiece.target, M + colW / 2, y + 10, 'center');
    write(doc, t.toPiece.yours, M + colW + 10 + colW / 2, y + 10, 'center');
    const boxY = y + 13;
    const boxH = rowH - 17;
    const studentMarks: Marks = { ...NO_MARKS, extra: [...r.extra, ...(r.extraHidden ?? [])], missing: [...r.missing], missingHidden: [...(r.missingHidden ?? [])] };
    const cols: [number, SegKey[] | undefined, SegKey[], SegKey[], Marks][] = [
      [0, undefined, target, targetHidden, NO_MARKS],
      [1, target, student, studentHidden, studentMarks],
    ];
    for (const [col, segsBg, segsFg, dashed, marks] of cols) {
      const pos = fit(M + col * (colW + 10), boxY, colW, boxH, w, h, 10);
      const f: Frame = { x: pos.x, y: pos.y, unit: pos.unit, hUnits: h, minX: b.minX, minY: b.minY };
      drawDots(doc, f, w);
      drawMarked(doc, f, { solid: segsFg, dashed }, marks, segsBg);
    }
    y += rowH;
  }
  legend(doc, M, PAGE_H - M, { missingHidden: rows.some((r) => r.targetHidden !== undefined) });
  return doc;
}

/** Isometric drawing frame: sheet units (x right, y up) to page millimetres. */
interface IsoFrame {
  x: number;
  y: number;
  unit: number;
  height: number;
}

function isoLine(doc: jsPDF, f: IsoFrame, l: IsoLine): void {
  const [x1, y1] = isoToScreen(l.from[0] / FINE, l.from[1] / FINE);
  const [x2, y2] = isoToScreen(l.to[0] / FINE, l.to[1] / FINE);
  doc.line(f.x + x1 * f.unit, f.y + (f.height - y1) * f.unit, f.x + x2 * f.unit, f.y + (f.height - y2) * f.unit);
}

function isoDashed(doc: jsPDF, f: IsoFrame, ls: IsoLine[]): void {
  const d = f.unit * 0.25;
  doc.setLineDashPattern([d, d], d / 2);
  for (const l of ls) isoLine(doc, f, l);
  doc.setLineDashPattern([], 0);
}

/** The student's perspective with correction marks, as on screen (one cross or ring per wrong line). */
function drawIsoMarked(doc: jsPDF, f: IsoFrame, drawn: PdfIsoSheet['drawn'], marks: IsoMarks): void {
  doc.setLineCap('round');
  doc.setDrawColor(...INK);
  doc.setLineWidth(Math.max(0.45, f.unit * 0.07));
  for (const l of isoLines(drawn.solid)) isoLine(doc, f, l);
  isoDashed(doc, f, isoLines(drawn.dashed));
  const missing = isoLines(marks.missing);
  const missingHidden = isoLines(marks.missingHidden);
  doc.setDrawColor(...ORANGE_BAND);
  doc.setLineWidth(Math.max(1.2, f.unit * 0.24));
  for (const l of [...missing, ...missingHidden]) isoLine(doc, f, l);
  doc.setDrawColor(...ORANGE);
  doc.setLineWidth(Math.max(0.4, f.unit * 0.06));
  for (const l of missing) isoLine(doc, f, l);
  isoDashed(doc, f, missingHidden);
  const extra = isoLines(marks.extra);
  const wrong = isoLines(marks.wrongStyle);
  doc.setDrawColor(...RED);
  doc.setLineWidth(Math.max(1, f.unit * 0.18));
  for (const l of [...extra, ...wrong]) isoLine(doc, f, l);
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(Math.max(0.25, f.unit * 0.04));
  const r = Math.max(0.5, f.unit * 0.1);
  const mid = (l: IsoLine): [number, number] => {
    const [x1, y1] = isoToScreen(l.from[0] / FINE, l.from[1] / FINE);
    const [x2, y2] = isoToScreen(l.to[0] / FINE, l.to[1] / FINE);
    return [f.x + ((x1 + x2) / 2) * f.unit, f.y + (f.height - (y1 + y2) / 2) * f.unit];
  };
  for (const l of extra) {
    const [mx, my] = mid(l);
    doc.line(mx - r, my - r, mx + r, my + r);
    doc.line(mx + r, my - r, mx - r, my + r);
  }
  for (const l of wrong) {
    const [mx, my] = mid(l);
    doc.circle(mx, my, r, 'S');
  }
}

export function buildToIsoPdf(c: PdfCommon, sheet: PdfIsoSheet): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  let y = header(doc, c);
  sectionTitle(doc, sheet.gradeHidden ? `${t.pdf.isoDrawing} · ${t.pdf.hiddenGraded}` : t.pdf.isoDrawing, y);
  y += 4;
  const bottom = PAGE_H - M - 8;
  const pos = fit(M, y, PAGE_W - 2 * M, bottom - y, sheet.width, sheet.height);
  const f: IsoFrame = { x: pos.x, y: pos.y, unit: pos.unit, height: sheet.height };
  doc.setFillColor(176, 186, 200);
  for (const n of ISO.nodes(sheet.width, sheet.height)) {
    const [sx, sy] = isoToScreen(n[0], n[1]);
    doc.circle(f.x + sx * f.unit, f.y + (f.height - sy) * f.unit, Math.max(0.18, f.unit * 0.035), 'F');
  }
  drawIsoMarked(doc, f, sheet.drawn, sheet.marks);
  legend(doc, M, PAGE_H - M, { wrongStyle: [...sheet.marks.wrongStyle].length > 0, missingHidden: sheet.gradeHidden });
  return doc;
}
