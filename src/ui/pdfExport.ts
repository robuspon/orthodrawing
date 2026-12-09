/** Glue between exercise screens and the PDF builder: asks for the name, captures the piece, saves the file. */
import type { Exercise } from '../core/share/exercise';
import { es } from '../i18n/es';
import type { SummaryItem } from './gradeResults';
import { type PdfCompareRow, type PdfSheet, buildToPiecePdf, buildToViewsPdf, pdfFileName } from './pdf';
import { askStudentInfo } from './studentDialog';

export interface PdfRequest {
  exercise: Exercise;
  corrections: number;
  summary: SummaryItem[];
  messages: string[];
  capture: () => string;
  content: { kind: 'sheet'; sheet: PdfSheet } | { kind: 'compare'; rows: PdfCompareRow[] };
}

export async function exportPdf(r: PdfRequest): Promise<void> {
  const who = await askStudentInfo();
  if (!who) return;
  try {
    const common = {
      exerciseTitle: r.exercise.title,
      mode: r.exercise.mode,
      studentName: who.name,
      group: who.group,
      date: new Date(),
      corrections: r.corrections,
      isoImage: { url: r.capture(), width: 900, height: 700 },
      summary: r.summary,
      // In the PDF missing lines are always drawn: drop the on-screen hint.
      messages: r.messages.filter((m) => m !== es.grade.missingHint),
    };
    const doc = r.content.kind === 'sheet' ? buildToViewsPdf(common, r.content.sheet) : buildToPiecePdf(common, r.content.rows);
    doc.save(pdfFileName(r.exercise.title, who.name));
  } catch (err) {
    console.error('PDF export failed', err);
    window.alert(es.pdf.error);
  }
}
