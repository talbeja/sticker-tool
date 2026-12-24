// The v2.6.2 barrel loads animation helpers even without optional Reanimated.
import "@shopify/react-native-skia/lib/commonjs/skia/NativeSetup";
import {
  AlphaType,
  ClipOp,
  ColorType,
  FilterMode,
  ImageFormat,
  MipmapMode,
  Skia,
  type SkCanvas,
} from "@shopify/react-native-skia/lib/commonjs/skia";
// Metro needs the source view for React Native codegen.
export const { SkiaPictureView } =
  require("@shopify/react-native-skia/src/views/SkiaPictureView") as typeof import("@shopify/react-native-skia/lib/commonjs/views/SkiaPictureView");
import { checkedPng, describeFrame, drawFrame, exportFrame, type EditorSession, type Frame } from "@sticker/editor-core";
import { type Sources, imageCache, maskFixture, checkPixels, checkMaskPixels, type BrushPreview } from "@sticker/editor-core/demo";

const info = { width: 256, height: 256, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Premul };
export function nativeRenderer() {
  const cache = (sources?: Sources) => imageCache((bytes,width,height) => {
    const data = Skia.Data.fromBytes(bytes);
    try {
      return Skia.Image.MakeImage({ ...info, width,height, alphaType: AlphaType.Unpremul }, data, width*4);
    } finally {
      data.dispose();
    }
  }, image => image.dispose(), sources);
  const images = cache();
  function draw(canvas: SkCanvas, frame: Frame, draft?: BrushPreview, pool = images) {
    pool.prepare(frame);
    drawFrame(frame, {
      begin(view, w, h) {
        canvas.save();
        canvas.concat(view);
        canvas.clipRect(Skia.XYWHRect(0, 0, w, h), ClipOp.Intersect, false);
      },
      image(ref, matrix, mask, id) {
        const image = pool.get(ref, mask, id, draft);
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
    stage: images.stage,
    png(state: EditorSession, size: number) {
      const frame = exportFrame(state.document, size);
      const surface = Skia.Surface.Make(size, size);
      if (!surface) throw Error("Cannot allocate export surface.");
      try {
        const target = surface.getCanvas();
        target.clear(Skia.Color("transparent"));
        draw(target, frame);
        surface.flush();
        const image = surface.makeImageSnapshot();
        try {
          return checkedPng(image.encodeToBytes(ImageFormat.PNG), size);
        } finally {
          image.dispose();
        }
      } finally {
        surface.dispose();
      }
    },
    stress(sources: Sources) {
      const pool = cache(sources);
      try {
        const surface = Skia.Surface.MakeOffscreen(256,256);
        if (!surface) throw Error("No stress surface");
        const canvas = surface.getCanvas();
        return {
          draw(state: EditorSession) {
            canvas.clear(Skia.Color("transparent"));
            draw(canvas, describeFrame(state), undefined, pool);
            surface.flush();
          },
          read: () => canvas.readPixels(16,128,{...info,width:1,height:1}),
          size: () => pool.size,
          dispose() { pool.dispose(); surface.dispose(); },
        };
      } catch (e) { pool.dispose(); throw e; }
    },
    dispose: images.dispose,
    render(state: EditorSession, verify: boolean, size: number, draft?: BrushPreview, bypass?: string) {
      const recorder = Skia.PictureRecorder();
      try {
        const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, 256, 256));
        draw(canvas, describeFrame(state, bypass), draft);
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
                draw(target, describeFrame(maskFixture()));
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
