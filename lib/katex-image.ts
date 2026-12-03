import katex from "katex";
import { toSvg } from "html-to-image";
import { loadImage } from "./images";

export type LatexImage = {
  dataUrl: string;
  w: number;
  h: number;
};

/**
 * KaTeX → SVG (via the rendered DOM) → PNG at 2x.
 * Returns null when the latex cannot be rendered.
 */
export async function latexToPng(latex: string): Promise<LatexImage | null> {
  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "0";
  host.style.top = "0";
  host.style.zIndex = "-1";
  host.style.pointerEvents = "none";
  host.style.background = "transparent";
  host.style.padding = "4px 8px";
  host.style.color = "#111111";
  host.style.fontSize = "22px";
  document.body.appendChild(host);

  try {
    katex.render(latex, host, {
      throwOnError: true,
      displayMode: true,
      output: "html",
    });
    const rect = host.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return null;

    const svgUrl = await toSvg(host, {
      cacheBust: true,
      width: Math.ceil(rect.width),
      height: Math.ceil(rect.height),
      style: { background: "transparent" },
    });
    const image = await loadImage(svgUrl);
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    const canvas = document.createElement("canvas");
    canvas.width = cssW * 2;
    canvas.height = cssH * 2;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return {
      dataUrl: canvas.toDataURL("image/png"),
      w: cssW,
      h: cssH,
    };
  } catch {
    return null;
  } finally {
    host.remove();
  }
}
