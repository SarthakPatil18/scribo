import { Box, type Editor, type TLImageShape, type TLShape } from "tldraw";
import { cropImageDataUrl, limitDataUrl, blankJpeg } from "./images";
import type { CaptureResult, PageBox } from "./types";

type Mark = { x: number; y: number; w: number; h: number };

function toPageBox(box: { x: number; y: number; w: number; h: number }): PageBox {
  return {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    maxX: box.x + box.w,
    maxY: box.y + box.h,
  };
}

function intersects(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function overlapArea(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): number {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  if (x1 <= x0 || y1 <= y0) return 0;
  return (x1 - x0) * (y1 - y0);
}

function isPdfImage(shape: TLShape): shape is TLImageShape {
  return shape.type === "image" && shape.meta?.source === "pdf";
}

function imageSrc(editor: Editor, shape: TLImageShape): string | null {
  if (!shape.props.assetId) return null;
  const asset = editor.getAsset(shape.props.assetId);
  if (!asset || asset.type !== "image") return null;
  return asset.props.src ?? null;
}

async function snapshotShapes(
  editor: Editor,
  ids: TLShape["id"][],
  bounds?: PageBox,
): Promise<string> {
  if (ids.length === 0) return blankJpeg();
  const result = await editor.toImageDataUrl(ids, {
    format: "png",
    background: true,
    scale: 2,
    pixelRatio: 1,
    padding: bounds ? 0 : 16,
    darkMode: false,
    bounds: bounds ? new Box(bounds.x, bounds.y, bounds.w, bounds.h) : undefined,
  });
  return limitDataUrl(result.url);
}

export async function captureShapeImage(
  editor: Editor,
  ids: TLShape["id"][],
): Promise<string> {
  return snapshotShapes(editor, ids);
}

export async function captureForAgent(
  editor: Editor,
  mark: Mark | null,
): Promise<CaptureResult> {
  const selected = editor.getSelectedShapes();
  const selection = editor.getSelectionPageBounds();
  const hasDraw = selected.some(
    (shape) => shape.type === "draw" || shape.type === "highlight",
  );
  const selectedPdf = selected.some(isPdfImage);

  const pdfShapes = editor.getCurrentPageShapes().filter(isPdfImage);
  const region = mark ?? (selection ? toPageBox(selection) : null);

  if (hasDraw && !selectedPdf) {
    const bounds = selection
      ? toPageBox(selection)
      : toPageBox(editor.getViewportPageBounds());
    const imageBase64 = await snapshotShapes(
      editor,
      selected.map((shape) => shape.id),
    );
    return { imageBase64, source: "ink", bounds, placement: "below" };
  }

  if (region) {
    let best: { shape: TLImageShape; bounds: PageBox; area: number } | null = null;
    for (const shape of pdfShapes) {
      const pageBounds = editor.getShapePageBounds(shape);
      if (!pageBounds) continue;
      const box = toPageBox(pageBounds);
      const area = overlapArea(box, region);
      if (area > 0 && (!best || area > best.area)) {
        best = { shape, bounds: box, area };
      }
    }
    if (best) {
      const src = imageSrc(editor, best.shape);
      const imageBase64 = src
        ? await cropImageDataUrl(src, best.bounds, region)
        : blankJpeg();
      return {
        imageBase64,
        source: "pdf",
        bounds: toPageBox(region),
        placement: "right",
      };
    }
  }

  if (selection && selected.length > 0) {
    const bounds = toPageBox(selection);
    const imageBase64 = await snapshotShapes(
      editor,
      selected.map((shape) => shape.id),
    );
    return {
      imageBase64,
      source: "ink",
      bounds,
      placement: hasDraw ? "below" : "right",
    };
  }

  const viewport = toPageBox(editor.getViewportPageBounds());
  const visible = editor.getCurrentPageShapes().filter((shape) => {
    const bounds = editor.getShapePageBounds(shape);
    return bounds ? intersects(bounds, viewport) : false;
  });
  const imageBase64 = await snapshotShapes(
    editor,
    visible.map((shape) => shape.id),
    viewport,
  );
  const center = {
    x: viewport.x + viewport.w / 2,
    y: viewport.y + viewport.h / 2,
    w: 0,
    h: 0,
    maxX: viewport.x + viewport.w / 2,
    maxY: viewport.y + viewport.h / 2,
  };
  return {
    imageBase64,
    source: "viewport",
    bounds: center,
    placement: "right",
  };
}
