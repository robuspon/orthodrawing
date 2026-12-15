/** Glue between exercise screens and the PDF builder: asks for the name, captures the piece, saves the file. */
import type { Piece } from '../core/piece';
import { type Exercise, isIsoAnswer } from '../core/share/exercise';
import { DEFAULT_PROFILE, type Views } from '../core/views';
import { t } from '../i18n';
import type { SummaryItem } from './gradeResults';
import { type PdfCompareRow, type PdfIsoSheet, type PdfSheet, buildToIsoPdf, buildToPiecePdf, buildToViewsPdf, pdfFileName } from './pdf';
import { askStudentInfo } from './studentDialog';

export interface PdfRequest {
  exercise: Exercise;
  corrections: number;
  summary: SummaryItem[];
  messages: string[];
  /** Image of the piece (exercises with a 3D piece on screen). */
  capture?: () => string;
  /** Views of the exercise, drawn when there is no piece to capture. */
  views?: { piece: Pick<Piece, 'nx' | 'ny' | 'nz'>; views: Views; showHidden?: boolean };
  content: { kind: 'sheet'; sheet: PdfSheet } | { kind: 'compare'; rows: PdfCompareRow[] } | { kind: 'iso'; sheet: PdfIsoSheet };
}

export async function exportPdf(r: PdfRequest): Promise<void> {
  const who = await askStudentInfo();
  if (!who) return;
  try {
    const common = {
      exerciseTitle: r.exercise.title,
      mode: r.exercise.mode,
      profileSide: r.exercise.profileSide ?? DEFAULT_PROFILE,
      studentName: who.name,
      group: who.group,
      date: new Date(),
      corrections: r.corrections,
      answerIso: isIsoAnswer(r.exercise),
      isoImage: r.capture ? { url: r.capture(), width: 900, height: 700 } : undefined,
      targetViews: r.views,
      summary: r.summary,
      // In the PDF missing lines are always drawn: drop the on-screen hint.
      messages: r.messages.filter((m) => m !== t.grade.missingHint),
    };
    const doc =
      r.content.kind === 'sheet'
        ? buildToViewsPdf(common, r.content.sheet)
        : r.content.kind === 'iso'
          ? buildToIsoPdf(common, r.content.sheet)
          : buildToPiecePdf(common, r.content.rows);
    doc.save(pdfFileName(r.exercise.title, who.name));
  } catch (err) {
    console.error('PDF export failed', err);
    window.alert(t.pdf.error);
  }
}
