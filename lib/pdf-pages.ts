export type RenderedPdfPage = {
  png: string;
  pixelWidth: number;
  pixelHeight: number;
  displayWidth: number;
  displayHeight: number;
};

const MAX_PAGES = 12;

export async function renderPdfFile(file: File): Promise<RenderedPdfPage[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const count = Math.min(doc.numPages, MAX_PAGES);
  const pages: RenderedPdfPage[] = [];

  for (let pageNumber = 1; pageNumber <= count; pageNumber += 1) {
    const page = await doc.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport }).promise;
    pages.push({
      png: canvas.toDataURL("image/png"),
      pixelWidth: canvas.width,
      pixelHeight: canvas.height,
      displayWidth: canvas.width / 2,
      displayHeight: canvas.height / 2,
    });
  }

  return pages;
}
