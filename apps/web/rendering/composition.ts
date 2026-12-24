import type { CanvasKit, Image, Surface } from "canvaskit-wasm";
import { checkedPng, drawFrame, exportFrame, type EditorDocument, type Frame } from "@sticker/editor-core";
import type { BrushPreview, imageCache } from "@sticker/editor-core/demo";

type Images = ReturnType<typeof imageCache<Image>>;

export function compose(kit: CanvasKit, surface: Surface, images: Images, frame: Frame,
  displayScale = 1, draft?: BrushPreview) {
  const canvas = surface.getCanvas();
  canvas.clear(kit.TRANSPARENT);
  images.prepare(frame);
  drawFrame(frame, {
    begin(view, w, h) {
      canvas.save();
      canvas.scale(displayScale, displayScale);
      canvas.concat(view);
      canvas.clipRect(kit.XYWHRect(0, 0, w, h), kit.ClipOp.Intersect, false);
    },
    image(ref, matrix, mask, id) {
      const image = images.get(ref, mask, id, draft);
      canvas.save();
      canvas.concat(matrix);
      canvas.drawImageOptions(image, 0, 0, kit.FilterMode.Linear, kit.MipmapMode.None);
      canvas.restore();
    },
    end() { canvas.restore(); },
  });
  surface.flush();
}

export function encodePng(kit: CanvasKit, images: Images, document: EditorDocument, size: number) {
  const frame = exportFrame(document, size);
  const surface = kit.MakeSurface(size, size);
  if (!surface) throw Error("Cannot allocate export surface.");
  try {
    compose(kit, surface, images, frame);
    const image = surface.makeImageSnapshot();
    try {
      return checkedPng(image.encodeToBytes(kit.ImageFormat.PNG), size);
    } finally {
      image.delete();
    }
  } finally {
    surface.dispose();
  }
}
