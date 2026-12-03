import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const doc = await PDFDocument.create();
const font = await doc.embedFont(StandardFonts.TimesRoman);
const bold = await doc.embedFont(StandardFonts.TimesRomanBold);

const pages = [
  {
    title: "Linear equations",
    lines: ["1. Solve for x:   2x + 5 = 13", "2. Solve for x:   7x - 4 = 24"],
  },
  {
    title: "Parentheses and fractions",
    lines: ["3. Solve for y:   3(y - 2) = 15", "4. Solve for n:   n/4 + 3 = 7"],
  },
  {
    title: "Two-step practice",
    lines: ["5. If 4y - 7 = 9, find y.", "6. Solve:   5x + 2 = 3x + 14"],
  },
];

for (const item of pages) {
  const page = doc.addPage([612, 792]);
  page.drawText("Scribo sample", {
    x: 72,
    y: 740,
    size: 12,
    font,
    color: rgb(0.35, 0.35, 0.35),
  });
  page.drawText(item.title, { x: 72, y: 690, size: 22, font: bold });
  let y = 620;
  for (const line of item.lines) {
    page.drawText(line, { x: 72, y, size: 20, font });
    y -= 90;
  }
}

writeFileSync(join(root, "public/sample-math.pdf"), await doc.save());
