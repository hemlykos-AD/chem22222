/**
 * Generates a valid, self-contained multi-page PDF binary (PDF 1.4) in memory.
 * Used when previewing seeded documents in Local Preview Mode so that `pdfjs-dist`
 * renders real PDF canvas pages with real pagination, zoom, and download support.
 */
function escapePdfText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

export function buildPdfBytes(options: {
  title: string;
  subtitle: string;
  subject: string;
  semester: string;
  year: string;
  description: string;
  pageCount?: number;
}): Uint8Array {
  const pageCount = Math.max(1, Math.min(options.pageCount ?? 3, 8));
  const objects: string[] = [];

  // 1: Catalog, 2: Pages, 3: Font Helvetica, 4: Font Helvetica-Bold
  const pageIds: number[] = [];
  let nextId = 5;

  for (let i = 0; i < pageCount; i += 1) {
    const pageId = nextId++;
    const contentId = nextId++;
    pageIds.push(pageId);

    const lines: string[] = [
      "BT",
      "/F2 10 Tf 54 756 Td",
      "(DEPARTMENT OF CHEMISTRY  |  ACADEMIC PORTAL) Tj",
      "/F2 18 Tf 0 -28 Td",
      `(${escapePdfText(options.title.slice(0, 68))}) Tj`,
      "/F1 11 Tf 0 -20 Td",
      `(${escapePdfText(`${options.subject}  -  ${options.year}  (${options.semester})`)}) Tj`,
      "ET",
      "0.85 0.85 0.88 RG 1 w 54 694 m 558 694 l S",
      "BT",
      "/F2 11 Tf 54 670 Td",
      `(${escapePdfText(i === 0 ? "Overview & Instructions" : `Section ${i + 1} - Core Chemistry Content`)}) Tj`,
      "/F1 10.5 Tf 0 -20 Td",
      `(${escapePdfText((options.description || options.subtitle).slice(0, 88))}) Tj`,
      "0 -24 Td",
      "(1. Apply thermodynamic and kinetic principles to explain reaction selectivity and mechanism.) Tj",
      "0 -18 Td",
      "(2. Analyze spectroscopic shifts across IR, 1H-NMR, 13C-NMR, and mass spectrometry data.) Tj",
      "0 -18 Td",
      "(3. Evaluate ligand-field splitting energy, orbital symmetry, and catalytic turnover steps.) Tj",
      "0 -26 Td",
      `(${escapePdfText(`Document Reference: CHEM-${options.year.replace(/\s+/g, "-")}-P${i + 1}`)}) Tj`,
      "/F1 9 Tf 0 -490 Td",
      `(${escapePdfText(`Page ${i + 1} of ${pageCount}  |  Chemistry Department Academic Library`)}) Tj`,
      "ET",
    ];

    const stream = lines.join("\n");
    objects[pageId] =
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`;
    objects[contentId] =
      `${contentId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`;
  }

  objects[1] = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>\nendobj\n`;
  objects[3] = "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n";
  objects[4] = "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n";

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let id = 1; id < nextId; id += 1) {
    offsets[id] = pdf.length;
    pdf += objects[id];
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${nextId}\n0000000000 65535 f \n`;
  for (let id = 1; id < nextId; id += 1) {
    pdf += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${nextId} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}
