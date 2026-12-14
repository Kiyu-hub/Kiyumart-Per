/**
 * Shared PDF receipt generator.
 *
 * Renders the same A5 receipt layout used for magic-link cart purchases and
 * authenticated-buyer orders. Branding (logo / name / primaryColor /
 * contact info) is passed in so callers can use either store branding
 * (magic-link) or platform branding (in-platform receipts).
 */

export interface PdfReceiptInput {
  /** Brand color in hex, e.g. "#16a34a". Falls back to teal. */
  brandColor: string;
  /** Dark logo shown on the white receipt header. */
  logoUrl?: string | null;
  /** Local brand logo used if the configured logo cannot be loaded. */
  fallbackLogoUrl?: string | null;
  /** QR code already rendered by the receipt page. */
  qrCodeDataUrl?: string | null;
  /** Order metadata rendered in the meta section. */
  orderNumber: string;
  date: string;
  storeName?: string | null;
  address?: string | null;
  /** Items in the receipt — name x qty, line total. */
  items: Array<{ name: string; quantity: number; price: number }>;
  /** Optional financial breakdown. If any are positive they're rendered. */
  subtotal?: number;
  deliveryFee?: number;
  processingFee?: number;
  couponDiscount?: number;
  /** Total paid — required, rendered in brand color. */
  total: number;
  currency?: string;
  /** Optional contact section at the bottom (platform or store). */
  contactEmail?: string | null;
  contactPhone?: string | null;
  /** Optional footer label (defaults to "Secured by Paystack"). */
  footerLabel?: string;
}

export async function loadImageAsPngDataUrl(
  source: string,
  timeoutMs = 3000,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const image = new Image();
  if (!source.startsWith("data:")) image.crossOrigin = "anonymous";
  await new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(
      () => reject(new Error("Image load timed out")),
      timeoutMs,
    );
    image.onload = () => {
      window.clearTimeout(timeout);
      resolve();
    };
    image.onerror = () => {
      window.clearTimeout(timeout);
      reject(new Error("Could not load image"));
    };
    image.src = source;
  });

  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (!width || !height) throw new Error("Image has invalid dimensions");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare image");
  context.drawImage(image, 0, 0);
  return { dataUrl: canvas.toDataURL("image/png"), width, height };
}

function parseHex(hex: string): [number, number, number] {
  const color = hex && hex.startsWith("#") ? hex : "#16a34a";
  return [
    parseInt(color.slice(1, 3), 16) || 22,
    parseInt(color.slice(3, 5), 16) || 163,
    parseInt(color.slice(5, 7), 16) || 74,
  ];
}

export async function svgElementToPngDataUrl(svg: SVGSVGElement): Promise<string> {
  const markup = new XMLSerializer().serializeToString(svg);
  const objectUrl = URL.createObjectURL(
    new Blob([markup], { type: "image/svg+xml;charset=utf-8" }),
  );
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Could not load the receipt QR code."));
      image.src = objectUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare the receipt QR code.");
    context.fillStyle = "#FFFFFF";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function generateBrandedReceiptPdf(input: PdfReceiptInput): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a5" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;
  const [r, g, b] = parseHex(input.brandColor);
  const currency = input.currency || "GHS";

  let logoLoaded = false;
  let logoDataUrl = "";
  let logoWidth = 0;
  let logoHeight = 0;
  const logoSources = [input.logoUrl, input.fallbackLogoUrl]
    .filter((src): src is string => Boolean(src))
    .filter((src, index, sources) => sources.indexOf(src) === index);
  for (const logoSource of logoSources) {
    try {
      const logo = await loadImageAsPngDataUrl(logoSource);
      const maxWidth = 58;
      const maxHeight = 12;
      const aspectRatio = logo.width / logo.height || 1;
      logoDataUrl = logo.dataUrl;
      logoWidth = Math.min(maxWidth, maxHeight * aspectRatio);
      logoHeight = logoWidth / aspectRatio;
      logoLoaded = true;
      break;
    } catch {
      // Try the fallback logo before failing receipt generation.
    }
  }
  if (!logoLoaded) throw new Error("The receipt logo could not be loaded.");
  const drawHeader = (continued = false) => {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, W, H, "F");
    doc.setDrawColor(224, 238, 236);
    doc.setLineWidth(0.35);
    doc.line(M, 25, W - M, 25);
    doc.setDrawColor(r, g, b);
    doc.setLineWidth(1.2);
    doc.line(M, 25, M + 28, 25);
    const logoX = (W - logoWidth) / 2;
    doc.addImage(logoDataUrl, "PNG", logoX, 5, logoWidth, logoHeight);
    doc.setTextColor(30, 45, 54);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(continued ? "Payment Receipt (continued)" : "Payment Receipt", W / 2, 36, { align: "center" });
    doc.setDrawColor(224, 238, 236);
    doc.setLineWidth(0.3);
    doc.line(M, 40, W - M, 40);
  };
  drawHeader();

  const drawFooter = () => {
    const pages = doc.getNumberOfPages();
    for (let page = 1; page <= pages; page += 1) {
      doc.setPage(page);
      doc.setDrawColor(224, 232, 232);
      doc.setLineWidth(0.3);
      doc.line(M, H - 15, W - M, H - 15);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(90, 105, 112);
      doc.text(input.footerLabel || "Secured by Paystack", M, H - 8);
      doc.text(`Page ${page} of ${pages}`, W - M, H - 8, { align: "right" });
    }
  };

  // ── Meta ────────────────────────────────────────────────────────────────
  let y = 48;
  const ensureSpace = (height: number) => {
    if (y + height <= H - 19) return;
    doc.addPage();
    drawHeader(true);
    y = 48;
  };
  doc.setFontSize(9);
  const meta: Array<[string, string]> = [
    ["Order #", input.orderNumber],
    ["Date", input.date],
  ];
  if (input.storeName) meta.push(["Store", input.storeName]);
  if (input.address) meta.push(["Address", input.address]);

  meta.forEach(([label, value]) => {
    const wrapped = doc.splitTextToSize(value, W - 60) as string[];
    const rowHeight = Math.max(8, wrapped.length * 4.5 + 3);
    ensureSpace(rowHeight + 1);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(120, 120, 120);
    doc.text(label, 14, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 30, 30);
    doc.text(wrapped, W - 14, y, { align: "right" });
    y += rowHeight;
    doc.setDrawColor(235, 239, 239);
    doc.line(M, y - 1, W - M, y - 1);
  });

  // ── Items ───────────────────────────────────────────────────────────────
  ensureSpace(18);
  doc.setFillColor(243, 248, 247);
  doc.roundedRect(M, y - 3, W - M * 2, 10, 1.5, 1.5, "F");
  doc.setDrawColor(220, 232, 230);
  doc.setLineWidth(0.3);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(50, 75, 78);
  doc.text("ITEMS", M + 3, y + 4);
  y += 12;

  input.items.forEach((item) => {
    const itemLine = doc.splitTextToSize(`${item.name} × ${item.quantity}`, W - 60) as string[];
    const rowHeight = Math.max(6, itemLine.length * 4.5 + 1);
    ensureSpace(rowHeight + 1);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(40, 40, 40);
    doc.setFontSize(8.5);
    doc.text(itemLine, 14, y);
    doc.setFont("helvetica", "bold");
    doc.text(`${currency} ${(item.price * item.quantity).toFixed(2)}`, W - 14, y, { align: "right" });
    y += rowHeight;
    doc.setDrawColor(238, 241, 241);
    doc.line(M, y, W - M, y);
  });

  // ── Financial breakdown (optional rows) ─────────────────────────────────
  ensureSpace(18);
  doc.setLineWidth(0.3);
  doc.setDrawColor(220, 232, 230);
  doc.line(M, y, W - M, y);
  y += 6;

  const writeRow = (label: string, amount: number, bold = false) => {
    ensureSpace(bold ? 14 : 9);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 11 : 9);
    doc.setTextColor(bold ? r : 65, bold ? g : 75, bold ? b : 80);
    doc.text(label, 14, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 45, 54);
    doc.text(`${currency} ${amount.toFixed(2)}`, W - 14, y, { align: "right" });
    y += bold ? 8 : 6;
  };

  if (typeof input.subtotal === "number" && input.subtotal > 0) writeRow("Subtotal", input.subtotal);
  if (typeof input.deliveryFee === "number" && input.deliveryFee > 0)
    writeRow("Delivery Fee", input.deliveryFee);
  if (typeof input.processingFee === "number" && input.processingFee > 0)
    writeRow("Paystack (charges)", input.processingFee);
  if (typeof input.couponDiscount === "number" && input.couponDiscount > 0)
    writeRow("Coupon Discount", -input.couponDiscount);

  // Total
  const hasContact = Boolean(input.contactEmail || input.contactPhone);
  const hasReceiptQr = Boolean(input.qrCodeDataUrl);
  ensureSpace(22 + (hasContact || hasReceiptQr ? 38 : 0));
  doc.setFillColor(243, 248, 247);
  doc.roundedRect(M, y - 5, W - M * 2, 18, 2, 2, "F");
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 45, 54);
  doc.text("Total Paid", M + 4, y + 1);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(r, g, b);
  doc.text(`${currency} ${input.total.toFixed(2)}`, W - M - 4, y + 1, { align: "right" });
  y += 18;

  // ── Contact ─────────────────────────────────────────────────────────────
  if (hasContact || hasReceiptQr) {
    const qrSize = 24;
    const qrX = W - M - qrSize;
    if (hasReceiptQr && input.qrCodeDataUrl) {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(224, 238, 236);
      doc.roundedRect(qrX - 2, y - 2, qrSize + 4, 33, 1, 1, "FD");
      doc.addImage(input.qrCodeDataUrl, "PNG", qrX, y, qrSize, qrSize);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(5.5);
      doc.setTextColor(90, 105, 112);
      doc.text("Scan to download", qrX + qrSize / 2, y + 29, { align: "center" });
    }

    if (hasContact) {
      const contactMaxWidth = hasReceiptQr ? qrX - M - 5 : W - M * 2;
      let contactY = y + 3;
      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(120, 120, 120);
      doc.text("NEED HELP?", M, contactY);
      contactY += 5;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(50, 50, 50);
      for (const contact of [input.contactEmail, input.contactPhone]) {
        if (!contact) continue;
        const lines = doc.splitTextToSize(contact, contactMaxWidth) as string[];
        doc.text(lines, M, contactY);
        contactY += Math.max(4, lines.length * 3.5);
      }
    }
    y += 38;
  }

  drawFooter();

  return doc.output("blob");
}
