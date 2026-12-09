/**
 * A4 PDF report generated in the browser (jsPDF). Drawings are vector lines,
 * the piece is a PNG capture of the Three.js canvas. Nothing leaves the
 * browser: the file is saved locally.
 */
import { jsPDF } from 'jspdf';
import { slug } from '../core/share/codec';
import type { ExerciseMode } from '../core/share/exercise';
import { type SegKey, segEndpoints } from '../core/segments';
import { es } from '../i18n/es';
import type { SummaryItem } from './gradeResults';

export interface PdfCommon {
  exerciseTitle: string;
  mode: ExerciseMode;
  studentName: string;
  group: string;
  date: Date;
  corrections: number;
  /** JPEG data URL of the isometric view, and its pixel size. */
  isoImage: { url: string; width: number; height: number };
  summary: SummaryItem[];
  messages: string[];
}

export interface PdfSheet {
  width: number;
  height: number;
  drawn: Iterable<SegKey>;
  extra: Iterable<SegKey>;
  missing: Iterable<SegKey>;
}

export interface PdfCompareRow {
  label: string;
  ok: boolean;
  target: Iterable<SegKey>;
  student: Iterable<SegKey>;
  extra: Iterable<SegKey>;
  missing: Iterable<SegKey>;
}

const PAGE_W = 210;
const PAGE_H = 297;
const M = 15;
const RED: [number, number, number] = [220, 38, 38];
const ORANGE: [number, number, number] = [234, 88, 12];
const GREEN: [number, number, number] = [22, 101, 52];
const INK: [number, number, number] = [15, 23, 42];
const MUTED: [number, number, number] = [100, 116, 139];

/** Standard PDF fonts only cover Latin-1: replace anything else. */
export function pdfText(s: string): string {
  return s
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/[^\u0000-ÿ]/g, '?');
}

export function pdfFileName(title: string, name: string): string {
  return `vistas_${slug(title)}_${slug(name, 'alumno')}.pdf`;
}

function formatDate(d: Date): string {
  return d.toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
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

function drawMarked(doc: jsPDF, f: Frame, drawn: Iterable<SegKey>, extra: Iterable<SegKey>, missing: Iterable<SegKey>, target?: Iterable<SegKey>): void {
  doc.setLineCap('round');
  if (target) {
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(Math.max(1.2, f.unit * 0.22));
    drawSegs(doc, f, target);
  }
  doc.setDrawColor(...INK);
  doc.setLineWidth(Math.max(0.45, f.unit * 0.07));
  drawSegs(doc, f, drawn);
  doc.setDrawColor(...ORANGE);
  doc.setLineWidth(Math.max(0.5, f.unit * 0.08));
  doc.setLineDashPattern([1.6, 1.2], 0);
  drawSegs(doc, f, missing);
  doc.setLineDashPattern([], 0);
  doc.setDrawColor(...RED);
  doc.setLineWidth(Math.max(1, f.unit * 0.18));
  const extraList = [...extra];
  drawSegs(doc, f, extraList);
  // White cross on each extra segment, so it does not rely on colour.
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(Math.max(0.25, f.unit * 0.04));
  const r = Math.max(0.5, f.unit * 0.1);
  for (const k of extraList) {
    const [a, b] = segEndpoints(k);
    const mx = px(f, (a[0] + b[0]) / 2);
    const my = py(f, (a[1] + b[1]) / 2);
    doc.line(mx - r, my - r, mx + r, my + r);
    doc.line(mx + r, my - r, mx - r, my + r);
  }
}

function legend(doc: jsPDF, x: number, y: number): void {
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.setLineCap('round');
  doc.setDrawColor(...RED);
  doc.setLineWidth(1.2);
  doc.line(x, y - 1, x + 8, y - 1);
  doc.text(pdfText(es.pdf.legendExtra), x + 10, y);
  doc.setDrawColor(...ORANGE);
  doc.setLineWidth(0.5);
  doc.setLineDashPattern([1.6, 1.2], 0);
  doc.line(x + 52, y - 1, x + 60, y - 1);
  doc.setLineDashPattern([], 0);
  doc.text(pdfText(es.pdf.legendMissing), x + 62, y);
}

/** Header, piece image and summary. Returns the y where the drawing area starts. */
function header(doc: jsPDF, c: PdfCommon): number {
  doc.setTextColor(...MUTED);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(pdfText(es.appTitle), M, M);
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  const titleLines = doc.splitTextToSize(pdfText(c.exerciseTitle), PAGE_W - 2 * M);
  doc.text(titleLines, M, M + 8);
  let y = M + 8 + titleLines.length * 6.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const mode = c.mode === 'toViews' ? es.exercise.modeToViews : es.exercise.modeToPiece;
  const rows: Array<[string, string]> = [
    [es.pdf.student, c.studentName || '-'],
    [es.pdf.group, c.group || '-'],
    [es.pdf.type, mode],
    [es.pdf.date, formatDate(c.date)],
    [es.pdf.corrections, String(c.corrections)],
  ];
  for (const [k, v] of rows) {
    doc.setFont('helvetica', 'bold');
    doc.text(pdfText(`${k}:`), M, y);
    doc.setFont('helvetica', 'normal');
    doc.text(pdfText(v), M + 34, y);
    y += 5.2;
  }
  y += 1;
  doc.setDrawColor(214, 221, 230);
  doc.setLineWidth(0.3);
  doc.line(M, y, PAGE_W - M, y);
  y += 5;

  // Piece image (left) and results (right).
  const imgW = 82;
  const imgH = (imgW * c.isoImage.height) / c.isoImage.width;
  doc.addImage(c.isoImage.url, c.isoImage.url.startsWith('data:image/png') ? 'PNG' : 'JPEG', M, y, imgW, imgH);
  doc.setDrawColor(214, 221, 230);
  doc.rect(M, y, imgW, imgH);

  const rx = M + imgW + 8;
  const rw = PAGE_W - M - rx;
  let ry = y + 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(pdfText(es.pdf.result), rx, ry);
  ry += 7;
  doc.setFontSize(10);
  for (const it of c.summary) {
    statusIcon(doc, rx, ry, it.ok);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...(it.ok ? GREEN : RED));
    doc.text(pdfText(`${it.label}: ${it.ok ? es.grade.ok : es.grade.wrong}`), rx + 5, ry);
    ry += 6;
  }
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  ry += 1;
  for (const m of c.messages) {
    const lines = doc.splitTextToSize(pdfText(`- ${m}`), rw);
    doc.text(lines, rx, ry);
    ry += lines.length * 4 + 1;
  }
  return Math.max(y + imgH, ry) + 8;
}

function sectionTitle(doc: jsPDF, text: string, y: number): void {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...INK);
  doc.text(pdfText(text), M, y);
}

/** Fits a w×h (units) drawing in a box, centred horizontally. */
function fit(x: number, y: number, boxW: number, boxH: number, w: number, h: number, maxUnit = 12): { x: number; y: number; unit: number } {
  const unit = Math.min(boxW / w, boxH / h, maxUnit);
  return { x: x + (boxW - w * unit) / 2, y, unit };
}

export function buildToViewsPdf(c: PdfCommon, sheet: PdfSheet): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  let y = header(doc, c);
  sectionTitle(doc, es.pdf.drawing, y);
  y += 4;
  const bottom = PAGE_H - M - 8;
  const pos = fit(M, y, PAGE_W - 2 * M, bottom - y, sheet.width, sheet.height);
  const f: Frame = { x: pos.x, y: pos.y, unit: pos.unit, hUnits: sheet.height, minX: 0, minY: 0 };
  drawDots(doc, f, sheet.width);
  drawMarked(doc, f, sheet.drawn, sheet.extra, sheet.missing);
  legend(doc, M, PAGE_H - M);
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
  sectionTitle(doc, es.pdf.compare, y);
  y += 3;
  const bottom = PAGE_H - M - 8;
  const rowH = (bottom - y) / rows.length;
  const colW = (PAGE_W - 2 * M - 10) / 2;
  for (const r of rows) {
    const target = [...r.target];
    const student = [...r.student];
    const b = bounds([...target, ...student]);
    const w = b.maxX - b.minX;
    const h = b.maxY - b.minY;
    doc.setFontSize(10);
    statusIcon(doc, M, y + 5, r.ok);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...(r.ok ? GREEN : RED));
    doc.text(pdfText(`${r.label}: ${r.ok ? es.grade.ok : es.grade.wrong}`), M + 5, y + 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text(pdfText(es.toPiece.target), M + colW / 2, y + 10, { align: 'center' });
    doc.text(pdfText(es.toPiece.yours), M + colW + 10 + colW / 2, y + 10, { align: 'center' });
    const boxY = y + 13;
    const boxH = rowH - 17;
    for (const [col, segsBg, segsFg, extra, missing] of [
      [0, undefined, target, [], []],
      [1, target, student, [...r.extra], [...r.missing]],
    ] as const) {
      const pos = fit(M + col * (colW + 10), boxY, colW, boxH, w, h, 10);
      const f: Frame = { x: pos.x, y: pos.y, unit: pos.unit, hUnits: h, minX: b.minX, minY: b.minY };
      drawDots(doc, f, w);
      drawMarked(doc, f, segsFg, extra, missing, segsBg);
    }
    y += rowH;
  }
  legend(doc, M, PAGE_H - M);
  return doc;
}
