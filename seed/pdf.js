const { randomUUID } = require('node:crypto');
const { writeFile } = require('node:fs/promises');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { filePath } = require('../middlewares/upload');

// Writes a one-page sample PDF and returns its file record.
async function samplePdf(name, heading, lines, uploadedAt = new Date()) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const [bold, plain] = await Promise.all([pdf.embedFont(StandardFonts.TimesRomanBold), pdf.embedFont(StandardFonts.TimesRoman)]);
  const navy = rgb(0.03, 0.17, 0.31);
  page.drawText("District Collector's Office", { x: 60, y: 770, size: 12, font: plain, color: navy });
  page.drawText(heading, { x: 60, y: 740, size: 17, font: bold, color: navy, maxWidth: 475 });
  page.drawLine({ start: { x: 60, y: 700 }, end: { x: 535, y: 700 }, thickness: 1, color: rgb(0.83, 0.64, 0.22) });
  lines.forEach((line, i) => page.drawText(line, { x: 60, y: 670 - i * 24, size: 12, font: plain }));
  page.drawText('Sample document for demonstration', { x: 60, y: 50, size: 9, font: plain, color: rgb(0.5, 0.5, 0.5) });
  const bytes = await pdf.save();
  const key = `${randomUUID()}.pdf`;
  await writeFile(filePath(key), bytes);
  return { key, name, size: bytes.length, mime: 'application/pdf', uploadedAt };
}

module.exports = { samplePdf };
