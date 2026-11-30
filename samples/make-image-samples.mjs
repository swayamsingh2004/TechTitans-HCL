/**
 * Makes the image samples for OCR testing (decision 31) from the existing SYNTHETIC
 * sample PDFs, so the fictional data stays identical:
 *   12-id-image.png       <- 01-valid-id.pdf rendered as a PNG image
 *   13-id-photo.jpg       <- 01-valid-id.pdf rendered as a JPEG "photo"
 *   14-scanned-address.pdf <- 02-valid-address.pdf as an image-only PDF (NO text layer),
 *                             like a scanned paper document
 *
 * Run from the repo root after `npm install` in server/:
 *   node samples/make-image-samples.mjs
 * Uses pdf-parse (approved) and its own rendering dependency @napi-rs/canvas; no new packages.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../server/package.json"));
const { PDFParse } = await import(require.resolve("pdf-parse"));
const { loadImage, createCanvas } = require("@napi-rs/canvas");

/** Renders page 1 of a PDF to PNG bytes at 2x scale. */
async function renderPage1(pdfPath) {
  const parser = new PDFParse({ data: new Uint8Array(readFileSync(pdfPath)) });
  const shot = await parser.getScreenshot({ scale: 2, first: 1, imageBuffer: true, imageDataUrl: false });
  await parser.destroy();
  return { png: Buffer.from(shot.pages[0].data), width: shot.pages[0].width, height: shot.pages[0].height };
}

/** PNG -> JPEG on a white background (JPEG has no transparency). */
async function toJpeg(png, width, height) {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(await loadImage(png), 0, 0);
  return canvas.encode("jpeg", 85);
}

/** A minimal one-page PDF that contains only a JPEG image: no text layer at all. */
function imageOnlyPdf(jpeg, width, height) {
  const pageW = Math.round(width / 2); // rendered at 2x, so the page is half the pixel size in points
  const pageH = Math.round(height / 2);
  const content = `q ${pageW} 0 0 ${pageH} 0 0 cm /Im0 Do Q`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
    null, // image object, written with binary data below
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  const parts = [Buffer.from("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n", "latin1")];
  const offsets = [];
  let length = parts[0].length;
  objects.forEach((body, i) => {
    offsets.push(length);
    const chunk =
      body === null
        ? Buffer.concat([
            Buffer.from(
              `${i + 1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
              "latin1",
            ),
            jpeg,
            Buffer.from("\nendstream\nendobj\n", "latin1"),
          ])
        : Buffer.from(`${i + 1} 0 obj\n${body}\nendobj\n`, "latin1");
    parts.push(chunk);
    length += chunk.length;
  });
  const xref =
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` +
    offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("") +
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`;
  parts.push(Buffer.from(xref, "latin1"));
  return Buffer.concat(parts);
}

const id = await renderPage1(join(here, "01-valid-id.pdf"));
writeFileSync(join(here, "12-id-image.png"), id.png);
writeFileSync(join(here, "13-id-photo.jpg"), await toJpeg(id.png, id.width, id.height));

const address = await renderPage1(join(here, "02-valid-address.pdf"));
const addressJpeg = await toJpeg(address.png, address.width, address.height);
writeFileSync(join(here, "14-scanned-address.pdf"), imageOnlyPdf(addressJpeg, address.width, address.height));

console.log("wrote 12-id-image.png, 13-id-photo.jpg, 14-scanned-address.pdf");
