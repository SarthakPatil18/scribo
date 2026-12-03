import { type Editor, type TLDrawShape } from "tldraw";
import { CREATED_BY } from "./agent-name";

export type Pen = {
  color: string;
  size: string;
  dash: string;
  glyphH: number;
};

type Glyph = { w: number; strokes: number[][][] };

/** Print-style strokes in a 100-tall box, close to a student pen rather than a font. */
const GLYPHS: Record<string, Glyph> = {
  "0": {
    w: 68,
    strokes: [[[36, 10], [16, 24], [10, 50], [16, 78], [36, 92], [56, 78], [62, 50], [56, 24], [36, 10]]],
  },
  "1": {
    w: 46,
    strokes: [
      [[22, 28], [32, 8]],
      [[32, 8], [30, 92]],
    ],
  },
  "2": {
    w: 70,
    strokes: [[[10, 30], [18, 12], [40, 8], [60, 20], [62, 36], [40, 58], [16, 78], [8, 90], [64, 92]]],
  },
  "3": {
    w: 68,
    strokes: [[[12, 24], [30, 8], [52, 16], [58, 32], [44, 46], [28, 48], [50, 54], [62, 70], [50, 90], [26, 96], [10, 82]]],
  },
  "4": {
    w: 68,
    strokes: [
      [[46, 8], [14, 64], [60, 64]],
      [[44, 8], [42, 96]],
    ],
  },
  "5": {
    w: 68,
    strokes: [[[56, 12], [16, 14], [12, 46], [30, 38], [52, 46], [62, 66], [50, 90], [22, 94], [10, 78]]],
  },
  "6": {
    w: 68,
    strokes: [[[50, 16], [28, 8], [12, 30], [8, 56], [16, 82], [36, 94], [54, 80], [56, 62], [38, 50], [14, 60]]],
  },
  "7": {
    w: 66,
    strokes: [[[8, 14], [60, 10], [26, 94]]],
  },
  "8": {
    w: 66,
    strokes: [
      [[34, 8], [14, 22], [16, 40], [34, 48], [54, 40], [56, 22], [34, 8]],
      [[34, 48], [14, 64], [16, 84], [34, 96], [54, 84], [56, 64], [34, 48]],
    ],
  },
  "9": {
    w: 68,
    strokes: [[[28, 50], [12, 34], [18, 12], [40, 8], [58, 24], [54, 44], [34, 52], [50, 54], [62, 74], [40, 96], [16, 82]]],
  },
  "-": { w: 52, strokes: [[[4, 50], [48, 50]]] },
  ".": { w: 22, strokes: [[[6, 86], [12, 92], [8, 94]]] },
  "/": { w: 48, strokes: [[[40, 6], [8, 94]]] },
  x: {
    w: 64,
    strokes: [
      [[10, 18], [54, 86]],
      [[54, 18], [10, 86]],
    ],
  },
  " ": { w: 28, strokes: [] },
};

function toHalf(val: number): number {
  const floatView = new Float32Array(1);
  const int32View = new Int32Array(floatView.buffer);
  floatView[0] = val;
  const bits32 = int32View[0] >>> 0;
  let bits = (bits32 >> 16) & 0x8000;
  let mantissa = (bits32 >> 12) & 0x07ff;
  const exponent = (bits32 >> 23) & 0xff;
  if (exponent < 103) return bits;
  if (exponent > 142) return bits | 0x7c00;
  if (exponent < 113) {
    mantissa |= 0x0800;
    return bits | ((mantissa >> (114 - exponent)) + ((mantissa >> (113 - exponent)) & 1));
  }
  bits |= ((exponent - 112) << 10) | (mantissa >> 1);
  return bits + (mantissa & 1);
}

function encode(points: { x: number; y: number }[]): string {
  const buffer = new Uint8Array(12 + (points.length - 1) * 6);
  const view = new DataView(buffer.buffer);
  view.setFloat32(0, points[0].x, true);
  view.setFloat32(4, points[0].y, true);
  view.setFloat32(8, 0.5, true);
  let px = points[0].x;
  let py = points[0].y;
  for (let i = 1; i < points.length; i += 1) {
    const point = points[i];
    const offset = 12 + (i - 1) * 6;
    view.setUint16(offset, toHalf(point.x - px), true);
    view.setUint16(offset + 2, toHalf(point.y - py), true);
    view.setUint16(offset + 4, toHalf(0), true);
    px = point.x;
    py = point.y;
  }
  let binary = "";
  for (const byte of buffer) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function strokeShape(
  editor: Editor,
  x: number,
  y: number,
  points: { x: number; y: number }[],
  pen: Pen,
) {
  editor.createShape({
    type: "draw",
    x,
    y,
    meta: { createdBy: CREATED_BY },
    props: {
      color: pen.color,
      fill: "none",
      dash: pen.dash,
      size: pen.size,
      isComplete: true,
      isClosed: false,
      isPen: false,
      scale: 1,
      scaleX: 1,
      scaleY: 1,
      segments: [{ type: "free", path: encode(points) }],
    } as TLDrawShape["props"],
  });
}

function inkBox(strokes: number[][][]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const stroke of strokes) {
    for (const [x, y] of stroke) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  return { minX, minY, maxX, maxY };
}

/** Writes the value as pen strokes, the same size and weight as the student's ink. */
export function writeInkValue(
  editor: Editor,
  value: string,
  at: { x: number; midY: number },
  pen: Pen,
): boolean {
  let cursor = at.x;
  let wrote = false;
  editor.run(() => {
    for (const char of value) {
      const glyph = GLYPHS[char] ?? GLYPHS[char.toLowerCase()];
      if (!glyph || glyph.strokes.length === 0) {
        cursor += pen.glyphH * 0.28;
        continue;
      }
      const box = inkBox(glyph.strokes);
      const scale = pen.glyphH / Math.max(1, box.maxY - box.minY);
      const top = at.midY - pen.glyphH / 2;
      for (const stroke of glyph.strokes) {
        if (stroke.length < 2) continue;
        const points = stroke.map(([px, py], index) => ({
          x: (px - box.minX) * scale + (box.maxY - py) * scale * 0.08 + Math.sin(index * 1.7) * 0.6,
          y: (py - box.minY) * scale + Math.cos(index * 1.3) * 0.4,
        }));
        strokeShape(editor, cursor, top, points, pen);
        wrote = true;
      }
      cursor += (box.maxX - box.minX) * scale + pen.glyphH * 0.12;
    }
  });
  return wrote;
}
