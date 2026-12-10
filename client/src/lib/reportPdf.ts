import logoDark from "@assets/kiyumart_logo_dark.png";
import { loadImageAsPngDataUrl } from "@/lib/pdfReceipt";

/**
 * Builds a real PDF file in the browser and saves it straight to the device.
 * No pop-up window and no print dialog, so it works on phones and when
 * pop-ups are blocked (the old print-window reports failed in both cases).
 */
export interface ReportTable {
  title: string;
  columns: string[];
  rows: string[][];
  /** Column indexes to right-align (amounts). */
  alignRight?: number[];
  /** Relative column widths (defaults to equal). */
  widths?: number[];
  empty?: string;
}

export interface ReportPdfInput {
  title: string;
  subtitle?: string;
  summary: Array<[string, string]>;
  details?: Array<[string, string]>;
  detailsTitle?: string;
  tables: ReportTable[];
  fileName: string;
}

const TEAL: [number, number, number] = [0, 121, 107];
const INK: [number, number, number] = [16, 42, 67];
const MUTED: [number, number, number] = [92, 107, 122];
const LINE: [number, number, number] = [217, 226, 236];

export async function downloadReportPdf(input: ReportPdfInput): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 40;
  const logo = await loadImageAsPngDataUrl(logoDark);
  let y = M;

  const footer = () => {
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.addImage(logo.dataUrl, "PNG", M, H - 31, 45, 9.2);
      doc.text(`Page ${i} of ${pages}`, W - M, H - 20, { align: "right" });
    }
  };

  const ensure = (needed: number) => {
    if (y + needed > H - 40) {
      doc.addPage();
      y = M;
    }
  };

  const fit = (text: string, width: number) => {
    const clean = String(text ?? "");
    if (doc.getTextWidth(clean) <= width) return clean;
    let out = clean;
    while (out.length > 1 && doc.getTextWidth(out + "…") > width) out = out.slice(0, -1);
    return out + "…";
  };

  // Header
  doc.addImage(logo.dataUrl, "PNG", M, y - 8, 84, 17.2);
  y += 28;
  doc.setFontSize(18);
  doc.setTextColor(...INK);
  doc.text(input.title, M, y);
  y += 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(input.subtitle || `Prepared ${new Date().toLocaleString("en-GB")}`, M, y);
  y += 14;
  doc.setDrawColor(...LINE);
  doc.line(M, y, W - M, y);
  y += 18;

  // Summary grid (3 per row)
  const cols = 3;
  const gap = 10;
  const cardW = (W - M * 2 - gap * (cols - 1)) / cols;
  const cardH = 46;
  input.summary.forEach(([label, value], i) => {
    const col = i % cols;
    if (col === 0 && i > 0) y += cardH + gap;
    if (col === 0) ensure(cardH);
    const x = M + col * (cardW + gap);
    doc.setDrawColor(...LINE);
    doc.roundedRect(x, y, cardW, cardH, 6, 6);
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(fit(label.toUpperCase(), cardW - 20), x + 10, y + 16);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...INK);
    doc.text(fit(value, cardW - 20), x + 10, y + 35);
    doc.setFont("helvetica", "normal");
  });
  if (input.summary.length) y += cardH + 22;

  const sectionTitle = (title: string) => {
    ensure(30);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...INK);
    doc.text(title, M, y);
    doc.setFont("helvetica", "normal");
    y += 12;
  };

  if (input.details?.length) {
    sectionTitle(input.detailsTitle || "Details");
    doc.setFontSize(9);
    input.details.forEach(([k, v]) => {
      ensure(16);
      doc.setTextColor(...MUTED);
      doc.text(k, M, y + 10);
      doc.setTextColor(...INK);
      doc.text(fit(v, W / 2 - M), W - M, y + 10, { align: "right" });
      y += 16;
      doc.setDrawColor(...LINE);
      doc.line(M, y, W - M, y);
    });
    y += 20;
  }

  for (const table of input.tables) {
    sectionTitle(table.title);
    const n = table.columns.length;
    const tw = W - M * 2;
    const weights = table.widths && table.widths.length === n ? table.widths : table.columns.map(() => 1);
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    const colW = weights.map((w) => (tw * w) / totalWeight);
    const colX = colW.map((_, i) => M + colW.slice(0, i).reduce((a, b) => a + b, 0));
    const cellX = (i: number, right: boolean) => (right ? colX[i] + colW[i] - 4 : colX[i] + 4);
    const rowH = 18;
    const drawHead = () => {
      doc.setFillColor(245, 248, 250);
      doc.rect(M, y, tw, rowH, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      table.columns.forEach((c, i) => {
        const right = table.alignRight?.includes(i);
        doc.text(fit(c, colW[i] - 8), cellX(i, !!right), y + 12, right ? { align: "right" } : undefined);
      });
      doc.setFont("helvetica", "normal");
      y += rowH;
    };
    ensure(rowH * 2);
    drawHead();
    if (!table.rows.length) {
      doc.setFontSize(9);
      doc.setTextColor(...MUTED);
      doc.text(table.empty || "Nothing in this range.", M + 4, y + 13);
      y += rowH + 14;
      continue;
    }
    doc.setFontSize(8.5);
    for (const row of table.rows) {
      if (y + rowH > H - 40) {
        doc.addPage();
        y = M;
        drawHead();
        doc.setFontSize(8.5);
      }
      doc.setTextColor(...INK);
      row.forEach((cell, i) => {
        const right = table.alignRight?.includes(i);
        doc.text(fit(cell, colW[i] - 8), cellX(i, !!right), y + 12, right ? { align: "right" } : undefined);
      });
      y += rowH;
      doc.setDrawColor(...LINE);
      doc.line(M, y, M + tw, y);
    }
    y += 22;
  }

  footer();
  doc.save(input.fileName);
}
