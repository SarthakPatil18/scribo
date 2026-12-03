import {
  AssetRecordType,
  createShapeId,
  type Editor,
  type TLShapeId,
} from "tldraw";

export function placeImage(
  editor: Editor,
  options: {
    src: string;
    x: number;
    y: number;
    displayW: number;
    displayH: number;
    pixelW: number;
    pixelH: number;
    name: string;
    meta?: Record<string, string | number | boolean>;
    altText?: string;
  },
): TLShapeId {
  const assetId = AssetRecordType.createId();
  const mimeType = options.src.startsWith("data:image/jpeg")
    ? "image/jpeg"
    : "image/png";
  editor.createAssets([
    AssetRecordType.create({
      id: assetId,
      type: "image",
      props: {
        name: options.name,
        src: options.src,
        w: options.pixelW,
        h: options.pixelH,
        mimeType,
        isAnimated: false,
      },
    }),
  ]);
  const id = createShapeId();
  editor.createShape({
    id,
    type: "image",
    x: options.x,
    y: options.y,
    meta: options.meta ?? {},
    props: {
      assetId,
      w: options.displayW,
      h: options.displayH,
      altText: options.altText ?? options.name,
    },
  });
  return id;
}
