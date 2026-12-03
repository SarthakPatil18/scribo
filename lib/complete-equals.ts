import { renderPlaintextFromRichText, type Editor, type TLShape, type TLShapeId } from "tldraw";
import { CREATED_BY } from "./agent-name";
import type { PageBox } from "./types";

export type CompletionTarget = {
  key: string;
  ids: TLShapeId[];
  /** The blank equals itself. The value is written at maxX, on this line. */
  bounds: PageBox;
  transcript: string;
  pen?: { color: string; size: string; dash: string; glyphH: number };
};

type Ranked = { target: CompletionTarget; order: string };

function isNova(shape: TLShape): boolean {
  return shape.meta?.createdBy === CREATED_BY;
}

function pageBox(editor: Editor, shape: TLShape): PageBox | null {
  const bounds = editor.getShapePageBounds(shape);
  if (!bounds || bounds.w < 1) return null;
  const h = Math.max(bounds.h, 1);
  return {
    x: bounds.x,
    y: bounds.y,
    w: bounds.w,
    h,
    maxX: bounds.maxX,
    maxY: bounds.y + h,
  };
}

function union(boxes: PageBox[]): PageBox {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const maxX = Math.max(...boxes.map((box) => box.maxX));
  const maxY = Math.max(...boxes.map((box) => box.maxY));
  return { x, y, w: maxX - x, h: maxY - y, maxX, maxY };
}

function isHorizontalBar(bounds: PageBox): boolean {
  return (
    bounds.w >= 12 &&
    bounds.w <= 320 &&
    bounds.h <= Math.max(28, bounds.w * 0.6) &&
    bounds.w >= bounds.h * 1.25
  );
}

function penFrom(shape: TLShape, glyphH: number): NonNullable<CompletionTarget["pen"]> {
  const props = shape.props as { color?: string; size?: string; dash?: string };
  const sizes = new Set(["s", "m", "l", "xl"]);
  const dashes = new Set(["draw", "solid", "dashed", "dotted"]);
  return {
    color: props.color || "black",
    size: sizes.has(props.size ?? "") ? props.size! : "m",
    dash: dashes.has(props.dash ?? "") ? props.dash! : "draw",
    glyphH,
  };
}

function isFinishedDraw(shape: TLShape): boolean {
  if (shape.type !== "draw") return false;
  const props = shape.props as { isComplete?: boolean };
  return props.isComplete !== false;
}

function findText(editor: Editor, shapes: TLShape[]): Ranked | null {
  let best: Ranked | null = null;
  for (const shape of shapes) {
    if (shape.type !== "text") continue;
    const text = renderPlaintextFromRichText(editor, shape.props.richText).trim();
    if (!/=\s*$/.test(text)) continue;
    const before = text.replace(/=\s*$/, "").trim();
    if (!before) continue;
    const bounds = pageBox(editor, shape);
    if (!bounds) continue;
    if (best && shape.index <= best.order) continue;
    best = {
      order: shape.index,
      target: {
        key: `text:${shape.id}:${text}`,
        ids: [shape.id],
        bounds,
        transcript: text,
      },
    };
  }
  return best;
}

function findInk(editor: Editor, shapes: TLShape[]): Ranked | null {
  const draws = shapes.filter(isFinishedDraw);
  const bars: { shape: TLShape; bounds: PageBox }[] = [];
  for (const shape of draws) {
    const bounds = pageBox(editor, shape);
    if (bounds && isHorizontalBar(bounds)) bars.push({ shape, bounds });
  }

  let best: Ranked | null = null;
  for (let i = 0; i < bars.length; i += 1) {
    for (let j = i + 1; j < bars.length; j += 1) {
      const a = bars[i].bounds;
      const c = bars[j].bounds;
      const overlapX = Math.min(a.maxX, c.maxX) - Math.max(a.x, c.x);
      const minW = Math.min(a.w, c.w);
      if (overlapX < minW * 0.45) continue;
      const gap = Math.abs(a.y + a.h / 2 - (c.y + c.h / 2));
      if (gap < 4 || gap > 52) continue;
      const widthRatio = Math.max(a.w, c.w) / Math.max(1, Math.min(a.w, c.w));
      if (widthRatio > 2.6) continue;

      const eqMinX = Math.min(a.x, c.x);
      const eqMaxX = Math.max(a.maxX, c.maxX);
      const eqTop = Math.min(a.y, c.y);
      const eqBottom = Math.max(a.maxY, c.maxY);
      const eqMidY = (a.y + a.h / 2 + (c.y + c.h / 2)) / 2;
      const alreadyFilled = shapes.some((shape) => {
        const bounds = pageBox(editor, shape);
        if (!bounds || bounds.w < 8 || bounds.h < 8) return false;
        const onLine = Math.abs(bounds.y + bounds.h / 2 - eqMidY) < 40;
        const justRight = bounds.x > eqMaxX - 4 && bounds.maxX > eqMaxX + 14;
        return onLine && justRight && bounds.x < eqMaxX + 90;
      });
      if (alreadyFilled) continue;

      const context = shapes.filter((shape) => {
        if (shape.type === "draw" && !isFinishedDraw(shape)) return false;
        if (shape.type !== "draw" && shape.type !== "text" && shape.type !== "geo") {
          return false;
        }
        const bounds = pageBox(editor, shape);
        if (!bounds) return false;
        const inBand = bounds.maxY > eqMidY - 240 && bounds.y < eqMidY + 80;
        const inReach = bounds.maxX > eqMinX - 680 && bounds.x < eqMaxX + 36;
        return inBand && inReach;
      });
      const hasLeft = context.some((shape) => {
        const bounds = pageBox(editor, shape);
        return Boolean(bounds && bounds.maxX < eqMinX - 2);
      });
      if (!hasLeft) continue;

      const leftHeights = context
        .map((shape) => pageBox(editor, shape))
        .filter((bounds): bounds is PageBox =>
          Boolean(bounds && bounds.maxX < eqMinX - 2 && Math.abs(bounds.y + bounds.h / 2 - eqMidY) < 55),
        )
        .map((bounds) => bounds.h);
      const glyphH = Math.min(130, Math.max(36, leftHeights.length ? Math.max(...leftHeights) : 52));
      const newerBar = bars[i].shape.index > bars[j].shape.index ? bars[i].shape : bars[j].shape;
      const ids = context.map((shape) => shape.id).sort();
      const order = context.reduce(
        (max, shape) => (shape.index > max ? shape.index : max),
        "",
      );
      if (best && order <= best.order) continue;
      best = {
        order,
        target: {
          key: `ink:${ids.join(",")}`,
          ids,
          bounds: {
            x: eqMinX,
            y: eqTop,
            w: eqMaxX - eqMinX,
            h: Math.max(1, eqBottom - eqTop),
            maxX: eqMaxX,
            maxY: eqBottom,
          },
          pen: penFrom(newerBar, glyphH),
          transcript:
            "The student left an equals sign blank. Read the work on the page, including any problem written above, and return only the value that belongs in that blank.",
        },
      };
    }
  }
  return best;
}

/** Bounds of the writing currently on screen, so a spoken equals lands beside it. */
export function inkOnScreen(editor: Editor): PageBox | null {
  const viewport = editor.getViewportPageBounds();
  const boxes: PageBox[] = [];
  for (const shape of editor.getCurrentPageShapes()) {
    if (isNova(shape)) continue;
    if (shape.type !== "draw" && shape.type !== "text" && shape.type !== "geo") continue;
    const bounds = pageBox(editor, shape);
    if (!bounds) continue;
    const onScreen =
      bounds.maxX > viewport.x &&
      bounds.x < viewport.maxX &&
      bounds.maxY > viewport.y &&
      bounds.y < viewport.maxY;
    if (!onScreen) continue;
    boxes.push(bounds);
  }
  if (boxes.length === 0) return null;
  return union(boxes);
}

/** A handwritten equals, or a text shape that ends with one. */
export function findCompletionTarget(editor: Editor): CompletionTarget | null {
  const shapes = editor.getCurrentPageShapes().filter((shape) => !isNova(shape));
  const text = findText(editor, shapes);
  const ink = findInk(editor, shapes);
  if (text && ink) return text.order > ink.order ? text.target : ink.target;
  return text?.target ?? ink?.target ?? null;
}
