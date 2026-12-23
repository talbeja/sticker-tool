import init from "canvaskit-wasm";
import wasm from "canvaskit-wasm/bin/canvaskit.wasm?url";
import { describeFrame, drawFrame, type EditorSession } from "@sticker/editor-core";
import { type Sources, imageCache, maskFixture, checkPixels, checkMaskPixels, type BrushPreview } from "@sticker/editor-core/demo";

const ready = init({ locateFile: () => wasm });
export async function webRenderer(element: HTMLCanvasElement) {
  const kit = await ready;
  const info = {
    colorType: kit.ColorType.RGBA_8888,
    alphaType: kit.AlphaType.Premul,
    colorSpace: kit.ColorSpace.SRGB,
  };
  // The high-level helper can replace the DOM node, breaking pointer capture.
  const gl = kit.GetWebGLContext(element);
  const context = gl > 0 ? kit.MakeWebGLContext(gl) : null;
  const surface = context
    ? kit.MakeOnScreenGLSurface(context, element.width, element.height, kit.ColorSpace.SRGB)
    : gl > 0 ? null : kit.MakeSWCanvasSurface(element);
  function release() {
    surface?.dispose();
    context?.delete();
    if (gl > 0) kit.deleteContext(gl);
  }
  if (!surface) release();
  if (!surface) throw new Error("CanvasKit surface unavailable");
  const cache = (sources?: Sources) => imageCache(
    (pixels,width,height) => kit.MakeImage(
      { ...info, width, height, alphaType: kit.AlphaType.Unpremul }, pixels, width*4,
    ), image => image.delete(), sources,
  );
  const images = (() => {
    try { return cache(); }
    catch (error) { release(); throw error; }
  })();
  const canvas = surface.getCanvas();
  const scale = element.width / 256;
  const draw = (state: EditorSession, draft?: BrushPreview, bypass?: string, pool = images) => {
    canvas.clear(kit.TRANSPARENT);
    const frame = describeFrame(state, bypass);
    pool.prepare(frame);
    drawFrame(frame, {
      begin(view, w, h) {
        canvas.save();
        canvas.scale(scale, scale);
        canvas.concat(view);
        canvas.clipRect(kit.XYWHRect(0, 0, w, h), kit.ClipOp.Intersect, false);
      },
      image(ref, matrix, mask, id) {
        const image = pool.get(ref, mask, id, draft);
        canvas.save();
        canvas.concat(matrix);
        canvas.drawImageOptions(image, 0, 0, kit.FilterMode.Linear, kit.MipmapMode.None);
        canvas.restore();
      },
      end() {
        canvas.restore();
      },
    });
    surface.flush();
  };
  const read = (x: number, y: number) =>
    canvas.readPixels(Math.floor((x + 0.5) * scale), Math.floor((y + 0.5) * scale), {
      ...info, width: 1, height: 1,
    });
  let tested = false;
  return {
    stage: images.stage,
    decode(bytes: Uint8Array, width: number, height: number) {
      const image = kit.MakeImageFromEncoded(bytes);
      if (!image) throw Error("Unsupported image");
      try {
        if (image.width() !== width || image.height() !== height) throw Error("Unexpected dimensions");
        const data = image.readPixels(0, 0, {
          ...info, width, height, alphaType: kit.AlphaType.Unpremul,
        });
        if (!(data instanceof Uint8Array)) throw Error("Cannot read pixels");
        return data;
      } finally {
        image.delete();
      }
    },
    stress(sources: Sources) {
      const pool = cache(sources);
      return {
        draw: (s: EditorSession) => draw(s,undefined,undefined,pool),
        read: () => read(16,128), size: () => pool.size, dispose: pool.dispose,
      };
    },
    dispose() {
      images.dispose();
      release();
    },
    backend: surface.reportBackendTypeIsGPU() ? "WebGL" : "CPU",
    render(state: EditorSession, verify: boolean, draft?: BrushPreview, bypass?: string) {
      if (verify && !tested) {
        draw(maskFixture());
        console.log("CanvasKit mask probes", checkMaskPixels(read), "images", images.size);
        tested = true;
      }
      draw(state, draft, bypass);
      if (verify) {
        const count = checkPixels(state, read);
        console.log("CanvasKit probes", count, "images", images.size);
      }
    },
  };
}
