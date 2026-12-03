const MAX_LONG_SIDE = 1280;
const MAX_BYTES = 2 * 1024 * 1024;

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read image"));
    image.src = src;
  });
}

export function dataUrlByteLength(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

export function blankJpeg(): string {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 64, 64);
  return canvas.toDataURL("image/jpeg", 0.8);
}

type CropBox = { x: number; y: number; w: number; h: number };

/**
 * Crop a page image to the overlap between the image's page bounds and a
 * selection (or brush) box. Long side is capped at 1280px, output is JPEG.
 */
export async function cropImageDataUrl(
  dataUrl: string,
  imageBounds: CropBox,
  region: CropBox,
): Promise<string> {
  const image = await loadImage(dataUrl);
  const x0 = Math.max(region.x, imageBounds.x);
  const y0 = Math.max(region.y, imageBounds.y);
  const x1 = Math.min(region.x + region.w, imageBounds.x + imageBounds.w);
  const y1 = Math.min(region.y + region.h, imageBounds.y + imageBounds.h);

  let sx = 0;
  let sy = 0;
  let sw = image.naturalWidth;
  let sh = image.naturalHeight;

  if (x1 > x0 && y1 > y0 && imageBounds.w > 0 && imageBounds.h > 0) {
    sx = ((x0 - imageBounds.x) / imageBounds.w) * image.naturalWidth;
    sy = ((y0 - imageBounds.y) / imageBounds.h) * image.naturalHeight;
    sw = ((x1 - x0) / imageBounds.w) * image.naturalWidth;
    sh = ((y1 - y0) / imageBounds.h) * image.naturalHeight;
  }

  return rasterize(image, sx, sy, sw, sh);
}

export async function limitDataUrl(dataUrl: string): Promise<string> {
  const image = await loadImage(dataUrl);
  return rasterize(image, 0, 0, image.naturalWidth, image.naturalHeight);
}

function rasterize(
  image: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number },
  sx: number,
  sy: number,
  sw: number,
  sh: number,
): string {
  const sourceW = sw;
  const sourceH = sh;
  const long = Math.max(sourceW, sourceH);
  const scale = long > MAX_LONG_SIDE ? MAX_LONG_SIDE / long : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sourceW * scale));
  canvas.height = Math.max(1, Math.round(sourceH * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return blankJpeg();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

  let quality = 0.86;
  let url = canvas.toDataURL("image/jpeg", quality);
  while (dataUrlByteLength(url) > MAX_BYTES && quality > 0.45) {
    quality -= 0.1;
    url = canvas.toDataURL("image/jpeg", quality);
  }
  if (dataUrlByteLength(url) > MAX_BYTES) {
    const shrink = document.createElement("canvas");
    shrink.width = Math.max(1, Math.round(canvas.width * 0.6));
    shrink.height = Math.max(1, Math.round(canvas.height * 0.6));
    const sctx = shrink.getContext("2d");
    if (!sctx) return url;
    sctx.fillStyle = "#ffffff";
    sctx.fillRect(0, 0, shrink.width, shrink.height);
    sctx.drawImage(canvas, 0, 0, shrink.width, shrink.height);
    url = shrink.toDataURL("image/jpeg", 0.7);
  }
  return url;
}

export function latexToPlain(latex: string): string {
  return latex
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)")
    .replace(/\\sqrt\{([^{}]+)\}/g, "√($1)")
    .replace(/\\times/g, "×")
    .replace(/\\cdot/g, "·")
    .replace(/\\leq/g, "≤")
    .replace(/\\geq/g, "≥")
    .replace(/\\neq/g, "≠")
    .replace(/\\pm/g, "±")
    .replace(/\\pi/g, "π")
    .replace(/\\theta/g, "θ")
    .replace(/\\alpha/g, "α")
    .replace(/\\beta/g, "β")
    .replace(/\\infty/g, "∞")
    .replace(/\\left|\\right/g, "")
    .replace(/\\,/g, " ")
    .replace(/\\[a-zA-Z]+/g, "")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanLatex(input: string): string {
  let value = input.trim();
  if (value.startsWith("$$") && value.endsWith("$$")) value = value.slice(2, -2);
  else if (value.startsWith("$") && value.endsWith("$")) value = value.slice(1, -1);
  value = value.replace(/^\\\[/, "").replace(/\\\]$/, "");
  value = value.replace(/^\\\(/, "").replace(/\\\)$/, "");
  return value.trim();
}
