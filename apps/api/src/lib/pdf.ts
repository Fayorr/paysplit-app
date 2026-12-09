/**
 * A dependency-free PDF writer for plain text documents (statements and receipts).
 * Uses the built-in Helvetica fonts, so text is limited to Latin-1; callers write NGN, not the naira sign.
 */
export type PdfLine = { text: string; size?: number; bold?: boolean; gap?: number; x?: number; color?: [number, number, number] };

function escapePdf(text: string) {
  return text.replace(/[^\x20-\x7e\xa0-\xff]/g, "?").replace(/([\\()])/g, "\\$1");
}

export function renderPdf(lines: PdfLine[], options: { title: string }) {
  const pageHeight = 842;
  const pageWidth = 595;
  const margin = 50;
  const pages: string[] = [];
  let content: string[] = [];
  let y = pageHeight - margin;

  for (const line of lines) {
    const size = line.size ?? 10;
    const advance = (line.gap ?? 0) + size * 1.45;
    if (y - advance < margin) {
      pages.push(content.join("\n"));
      content = [];
      y = pageHeight - margin;
    }
    y -= advance;
    const [r, g, b] = line.color ?? [0.06, 0.09, 0.16];
    content.push(`BT ${r} ${g} ${b} rg /${line.bold ? "F2" : "F1"} ${size} Tf ${line.x ?? margin} ${y.toFixed(1)} Td (${escapePdf(line.text)}) Tj ET`);
  }
  pages.push(content.join("\n"));

  const objects: string[] = [];
  const add = (body: string) => objects.push(body) ;
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(""); // pages, filled below
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  add(`<< /Title (${escapePdf(options.title)}) /Producer (PaySplit) >>`);
  const kids: number[] = [];
  for (const page of pages) {
    const stream = Buffer.from(page, "latin1");
    add(`<< /Length ${stream.length} >>\nstream\n${page}\nendstream`);
    const contentId = objects.length;
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`);
    kids.push(objects.length);
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.map((id) => `${id} 0 R`).join(" ")}] /Count ${kids.length} >>`;

  let output = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(output, "latin1"));
    output += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(output, "latin1");
  output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  output += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  output += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(output, "latin1");
}
