import {
  createShapeId,
  toRichText,
  type Editor,
  type TLRichText,
  type TLShapeId,
} from "tldraw";
import { AGENT_NAME, CREATED_BY } from "./agent-name";
import { placeImage } from "./canvas-images";
import { cleanLatex, latexToPlain } from "./images";
import { writeInkValue, type Pen } from "./handwriting";
import { latexToPng, type LatexImage } from "./katex-image";
import type { AgentSuccess, PageBox } from "./types";

const STEP_GAP = 24;
const INNER_GAP = 8;
const STAGGER_MS = 40;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function shapesSince(editor: Editor, before: ReadonlySet<TLShapeId>): TLShapeId[] {
  const created: TLShapeId[] = [];
  for (const id of editor.getCurrentPageShapeIds()) {
    if (!before.has(id)) created.push(id);
  }
  return created;
}

/** Frame the question and the shapes just written, without zooming past 100%. */
function zoomToWork(editor: Editor, source: PageBox, created: TLShapeId[]) {
  let minX = source.x;
  let minY = source.y;
  let maxX = source.maxX;
  let maxY = source.maxY;
  for (const id of created) {
    const box = editor.getShapePageBounds(id);
    if (!box) continue;
    minX = Math.min(minX, box.x);
    minY = Math.min(minY, box.y);
    maxX = Math.max(maxX, box.maxX);
    maxY = Math.max(maxY, box.maxY);
  }
  editor.zoomToBounds(
    { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) },
    {
      animation: { duration: 220 },
      inset: 72,
      targetZoom: Math.max(1, editor.getZoomLevel()),
    },
  );
}

function boldRichText(text: string): TLRichText {
  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text, marks: [{ type: "bold" }] }],
      },
    ],
  };
}

function bottomOf(editor: Editor, id: TLShapeId, fallbackY: number, fallbackH: number) {
  const bounds = editor.getShapePageBounds(id);
  if (!bounds) return fallbackY + fallbackH;
  return bounds.maxY;
}

async function placeText(
  editor: Editor,
  options: {
    x: number;
    y: number;
    text: string;
    bold?: boolean;
    color: "blue" | "green" | "grey" | "black";
    size: "s" | "m" | "l";
    width?: number;
    font?: "sans" | "draw";
  },
): Promise<TLShapeId> {
  const id = createShapeId();
  editor.createShape({
    id,
    type: "text",
    x: options.x,
    y: options.y,
    meta: { createdBy: CREATED_BY },
    props: {
      richText: options.bold ? boldRichText(options.text) : toRichText(options.text),
      color: options.color,
      size: options.size,
      font: options.font ?? "sans",
      autoSize: !options.width,
      w: options.width ?? Math.max(80, options.text.length * 9),
      scale: 1,
      textAlign: "start",
    },
  });
  await sleep(STAGGER_MS);
  return id;
}

type PreparedBlock = {
  title: string;
  titleColor: "blue" | "green";
  image: LatexImage | null;
  fallback: string;
  note: string | null;
};

async function prepareBlocks(result: AgentSuccess): Promise<PreparedBlock[]> {
  const drafts: Array<{
    title: string;
    titleColor: "blue" | "green";
    latex: string;
    note: string | null;
  }> = result.steps.slice(0, 6).map((step) => ({
    title: step.title || "Step",
    titleColor: "blue",
    latex: cleanLatex(step.latex),
    note: step.note,
  }));
  const answerLatex = cleanLatex(result.answerLatex || result.answer || "");
  if (answerLatex) {
    drafts.push({
      title: "Answer",
      titleColor: "green",
      latex: answerLatex,
      note: result.uncertain ? `${AGENT_NAME} is not fully sure — double-check this.` : null,
    });
  }
  return Promise.all(
    drafts.map(async (draft) => ({
      title: draft.title,
      titleColor: draft.titleColor,
      image: draft.latex ? await latexToPng(draft.latex) : null,
      fallback: draft.latex ? latexToPlain(draft.latex) || draft.latex : "",
      note: draft.note,
    })),
  );
}

function placeArrow(
  editor: Editor,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  const id = createShapeId();
  editor.createShape({
    id,
    type: "arrow",
    x: 0,
    y: 0,
    meta: { createdBy: CREATED_BY },
    props: {
      kind: "arc",
      color: "blue",
      fill: "none",
      dash: "solid",
      size: "m",
      arrowheadStart: "none",
      arrowheadEnd: "arrow",
      font: "sans",
      start: { x: from.x, y: from.y },
      end: { x: to.x, y: to.y },
      bend: 0,
      richText: toRichText(""),
      labelPosition: 0.5,
      scale: 1,
      elbowMidPoint: 0.5,
      labelColor: "blue",
    },
  });
}

export async function insertSolution(
  editor: Editor,
  result: AgentSuccess,
  bounds: PageBox,
  placement: "right" | "below",
) {
  const blocks = await prepareBlocks(result);
  if (blocks.length === 0) return;

  const originX = placement === "right" ? bounds.maxX + 80 : bounds.x;
  let y = placement === "right" ? bounds.y : bounds.maxY + 80;
  const x = originX;
  const before = new Set(editor.getCurrentPageShapeIds());

  let arrowPlaced = false;
  for (const block of blocks) {
    const stepIds: TLShapeId[] = [];
    const titleId = await placeText(editor, {
      x,
      y,
      text: block.title,
      bold: true,
      color: block.titleColor,
      size: "m",
    });
    stepIds.push(titleId);
    y = bottomOf(editor, titleId, y, 28) + INNER_GAP;

    if (!arrowPlaced) {
      const from =
        placement === "right"
          ? { x: bounds.maxX, y: bounds.y + Math.max(bounds.h, 8) / 2 }
          : { x: bounds.x + Math.max(bounds.w, 8) / 2, y: bounds.maxY };
      const to =
        placement === "right"
          ? { x: x - 12, y: y - 16 }
          : { x: x + 28, y: bounds.maxY + 68 };
      placeArrow(editor, from, to);
      arrowPlaced = true;
      await sleep(STAGGER_MS);
    }

    if (block.image) {
      const imageId = placeImage(editor, {
        src: block.image.dataUrl,
        x,
        y,
        displayW: block.image.w,
        displayH: block.image.h,
        pixelW: block.image.w * 2,
        pixelH: block.image.h * 2,
        name: `${block.title}.png`,
        altText: block.fallback || block.title,
        meta: { createdBy: CREATED_BY },
      });
      stepIds.push(imageId);
      y = bottomOf(editor, imageId, y, block.image.h) + INNER_GAP;
      await sleep(STAGGER_MS);
    } else if (block.fallback) {
      const fallbackId = await placeText(editor, {
        x,
        y,
        text: block.fallback,
        color: "black",
        size: "m",
        width: 420,
      });
      stepIds.push(fallbackId);
      y = bottomOf(editor, fallbackId, y, 32) + INNER_GAP;
    }

    if (block.note) {
      const noteId = await placeText(editor, {
        x,
        y,
        text: block.note,
        color: "grey",
        size: "s",
        width: 420,
      });
      stepIds.push(noteId);
      y = bottomOf(editor, noteId, y, 24) + INNER_GAP;
    }

    if (stepIds.length > 1) {
      const groupId = createShapeId();
      editor.groupShapes(stepIds, { groupId, select: false });
      editor.updateShape({
        id: groupId,
        type: "group",
        meta: { createdBy: CREATED_BY },
      });
    }

    y += STEP_GAP;
  }

  const created = shapesSince(editor, before);
  if (created.length > 0) zoomToWork(editor, bounds, created);
}

function writtenValue(result: AgentSuccess): string {
  const latex = cleanLatex(result.answerLatex || "");
  const fromLatex = latex ? latexToPlain(latex).trim() : "";
  return (fromLatex || result.answer)
    .trim()
    .replace(/^(?:the answer is|answer:?)\s+/i, "")
    .replace(/^=+\s*/, "")
    .replace(/^[a-z]\s*=\s*/i, "")
    .replace(/\.+$/, "")
    .trim();
}

/** Writes only the missing value, on the same line, just after the equals sign. */
export async function insertCompletion(
  editor: Editor,
  result: AgentSuccess,
  bounds: PageBox,
  pen?: Pen,
) {
  const latex = cleanLatex(result.answerLatex || result.answer);
  const plain = writtenValue(result);
  if (!plain && !latex) return;
  const before = new Set(editor.getCurrentPageShapeIds());
  const frameWritten = () => {
    const created = shapesSince(editor, before);
    if (created.length > 0) zoomToWork(editor, bounds, created);
  };
  const midY = bounds.y + bounds.h / 2;
  const x = bounds.maxX + (pen ? Math.max(10, pen.glyphH * 0.28) : 14);
  if (pen && plain) {
    const wrote = writeInkValue(editor, plain, { x, midY }, pen);
    if (wrote) {
      frameWritten();
      return;
    }
  }
  if (latex && /\\|_|\^/.test(latex)) {
    const image = await latexToPng(latex);
    if (image) {
      placeImage(editor, {
        src: image.dataUrl,
        x,
        y: midY - image.h / 2,
        displayW: image.w,
        displayH: image.h,
        pixelW: image.w * 2,
        pixelH: image.h * 2,
        name: "answer.png",
        altText: plain || latex,
        meta: { createdBy: CREATED_BY },
      });
      frameWritten();
      return;
    }
  }
  if (!plain) return;
  await placeText(editor, {
    x,
    y: midY - 18,
    text: plain,
    color: "black",
    size: "l",
    font: "draw",
  });
  frameWritten();
}

export async function insertNote(editor: Editor, text: string) {
  const selection = editor.getSelectionPageBounds();
  const viewport = editor.getViewportPageBounds();
  const x = selection ? selection.maxX + 32 : viewport.midX - 160;
  const y = selection ? selection.y : viewport.midY - 16;
  await placeText(editor, {
    x,
    y,
    text,
    color: "black",
    size: "s",
    width: 320,
  });
}
