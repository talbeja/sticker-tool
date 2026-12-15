// The v2.6.2 barrel loads animation helpers even without optional Reanimated.
import "@shopify/react-native-skia/lib/commonjs/skia/NativeSetup";
import {
  AlphaType,
  ClipOp,
  ColorType,
  FilterMode,
  MipmapMode,
  Skia,
  type SkCanvas,
} from "@shopify/react-native-skia/lib/commonjs/skia";
// Metro needs the source view for React Native codegen.
export const { SkiaPictureView } =
  require("@shopify/react-native-skia/src/views/SkiaPictureView") as typeof import("@shopify/react-native-skia/lib/commonjs/views/SkiaPictureView");
import { describeFrame, drawFrame, type EditorSession } from "@sticker/editor-core";
import { imageCache, maskFixture, checkPixels, checkMaskPixels, type BrushPreview } from "@sticker/editor-core/demo";

const info = { width: 256, height: 256, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Premul };
export function nativeRenderer() {
  const images = imageCache((bytes) => {
    const data = Skia.Data.fromBytes(bytes);
    try {
      return Skia.Image.MakeImage({ ...info, alphaType: AlphaType.Unpremul }, data, 1024);
    } finally {
      data.dispose();
    }
  }, image => image.dispose());
  function draw(canvas: SkCanvas, state: EditorSession, draft?: BrushPreview, bypass?: string) {
    const frame = describeFrame(state, bypass);
    images.prepare(frame);
    drawFrame(frame, {
      begin(view, w, h) {
        canvas.save();
        canvas.concat(view);
        canvas.clipRect(Skia.XYWHRect(0, 0, w, h), ClipOp.Intersect, false);
      },
      image(ref, matrix, mask, id) {
        const image = images.get(ref, mask, id, draft);
        canvas.save();
        canvas.concat(matrix);
        canvas.drawImageOptions(image, 0, 0, FilterMode.Linear, MipmapMode.None);
        canvas.restore();
      },
      end() { canvas.restore(); },
    });
  }
  let tested = false;
  return {
    dispose: images.dispose,
    render(state: EditorSession, verify: boolean, size: number, draft?: BrushPreview, bypass?: string) {
      const recorder = Skia.PictureRecorder();
      try {
        const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, 256, 256));
        draw(canvas, state, draft, bypass);
        const picture = recorder.finishRecordingAsPicture();
        try {
          if (verify) {
            const surface = Skia.Surface.MakeOffscreen(256, 256);
            if (!surface) throw new Error("No verification surface");
            try {
              const target = surface.getCanvas();
              const read = (x: number, y: number) =>
                target.readPixels(x, y, { ...info, width: 1, height: 1 });
              if (!tested) {
                target.clear(Skia.Color("transparent"));
                draw(target, maskFixture());
                surface.flush();
                console.log("Skia mask probes", checkMaskPixels(read), "images", images.size);
                tested = true;
                // Release the verification-only mask images.
                images.clearDerived();
              }
              target.clear(Skia.Color("transparent"));
              target.drawPicture(picture);
              surface.flush();
              const count = checkPixels(state, read);
              console.log("Skia probes", count, "images", images.size);
            } finally {
              surface.dispose();
            }
          }
          const display = recorder.beginRecording(Skia.XYWHRect(0, 0, size, size));
          display.scale(size / 256, size / 256);
          const paint = Skia.Paint();
          paint.setColor(Skia.Color("#eaf0fa"));
          for (let y = 0; y < 16; y++)
            for (let x = y % 2; x < 16; x += 2)
              display.drawRect(Skia.XYWHRect(x * 16, y * 16, 16, 16), paint);
          paint.dispose();
          display.drawPicture(picture);
          return recorder.finishRecordingAsPicture();
        } finally {
          picture.dispose();
        }
      } finally {
        recorder.dispose();
      }
    },
  };
}
