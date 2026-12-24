import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createRoot } from "react-dom/client";
import { pngSizes, type EditorSession } from "@sticker/editor-core";
import {
  checkFileSize,
  importImage,
  layerActions,
  adjust,
  adjustments,
  demoSession,
  benchmark,
  measureFrames,
  overlay,
  maskControls,
  type MaskPanel,
  type MaskTool,
  type BrushPreview,
} from "@sticker/editor-core/demo";
import { webRenderer } from "./rendering/web.ts";
import { bindPointer } from "./interaction/pointer.ts";

type Renderer = Awaited<ReturnType<typeof webRenderer>>;
function Preview({
  state,
  renderer,
  canvas,
  enabled,
  commit,
  renders,
  busy,
  fail,
  verify,
  tool,
}: {
  state: EditorSession;
  renderer?: Renderer;
  canvas: RefObject<HTMLCanvasElement | null>;
  enabled: boolean;
  commit: (s: EditorSession) => void;
  renders: RefObject<number>;
  busy: RefObject<boolean>;
  fail: (message: string) => void;
  verify: boolean;
  tool: MaskTool;
}) {
  const [draft, setDraft] = useState<EditorSession>();
  const [brush, setBrush] = useState<BrushPreview>();
  const [size, resize] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => resize(entry.contentRect.width));
    observer.observe(canvas.current!);
    return () => observer.disconnect();
  }, [canvas]);
  useLayoutEffect(() => {
    if (!enabled) return;
    return bindPointer(
      canvas.current!,
      state,
      (s, stroke) => {
        setBrush(stroke);
        setDraft(s === state ? undefined : s);
      },
      (s) => {
        setBrush(undefined);
        setDraft(undefined);
        commit(s);
      },
      () => renders.current,
      busy,
      tool,
    );
  }, [canvas, enabled, state, commit, renders, busy, tool]);
  useLayoutEffect(() => {
    if (!renderer) return;
    try {
      const bypass = tool === "Original" ? state.selectedLayerId ?? undefined : undefined;
      renderer.render(draft ?? state, verify && !draft && !brush, brush, bypass);
    } catch (e) {
      fail(String(e));
    }
  }, [renderer, state, draft, verify, fail, brush, tool]);
  const box = !tool && size && overlay(draft ?? state, size);
  return (
    <div className="stage">
      <canvas ref={canvas} aria-label="Sticker canvas" onContextMenu={(e) => e.preventDefault()} />
      {brush && (
        <div className="brush" style={{
          left: brush.cursor.left, top: brush.cursor.top,
          width: brush.cursor.diameter, height: brush.cursor.diameter,
        }} />
      )}
      {!!box && (
        <>
          {box.lines.map(({ angle, ...line }, i) => (
            <div key={i} className="edge" style={{ ...line, transform: "rotate(" + angle + ")" }} />
          ))}
          {box.handles.map(({ icon, x, y }) => (
            <div aria-hidden key={icon} className="handle" style={{ left: x, top: y }}>
              {icon}
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const importing = useRef(false);
  const [notice, notify] = useState("");
  const [outputSize, setOutputSize] = useState<number>(pngSizes[1]);
  const [renderer, setRenderer] = useState<Renderer>();
  const [error, fail] = useState("");
  const [stats, report] = useState("");
  const [state, update] = useState(demoSession);
  const [panel, setPanel] = useState<MaskPanel>(null);
  const [stress, setStress] = useState(false);
  const [message, setMessage] = useState("");
  async function evaluate() {
    if (stress) return stop.current?.();
    if (busy.current || running || !renderer) return;
    let cancelled = false;
    stop.current = () => { cancelled = true; };
    setStress(true);
    run(true);
    try {
      const result = await benchmark(renderer.stress, setMessage, () => cancelled,
        () => renders.current, () => new Promise(resolve => requestAnimationFrame(() => resolve())),
        () => performance.now(), summary => console.log("P6", summary));
      setMessage(result);
    } catch (e) {
      setMessage("P6 stopped "+String(e));
    } finally {
      stop.current = undefined;
      setStress(false);
      run(false);
      if (mounted.current) {
        try {
          renderer.render(state, false, undefined, mask.tool === "Original" ? selected ?? undefined : undefined);
        } catch (e) { fail(String(e)); }
      }
    }
  }
  const [running, run] = useState(false);
  const mounted = useRef(false);
  const stop = useRef<() => void>(undefined);
  const renders = useRef(0),
    busy = useRef(false),
    fixture = useRef(true);
  renders.current++;
  const [commit] = useState(() => (s: EditorSession) => {
    fixture.current = false;
    notify("");
    update(s);
  });
  useEffect(() => {
    mounted.current = true;
    const el = canvas.current!;
    function lost() {
      importing.current = false;
      stop.current?.();
      fail("Graphics context lost.");
    }
    el.addEventListener("webglcontextlost", lost);
    let disposed = false,
      release: (() => void) | undefined;
    el.width = el.height = Math.ceil(440 * devicePixelRatio);
    webRenderer(el)
      .then((r) => {
        if (disposed) return r.dispose();
        release = r.dispose;
        setRenderer(r);
      })
      .catch((e) => fail(String(e)));
    return () => {
      importing.current = false;
      mounted.current = false;
      disposed = true;
      el.removeEventListener("webglcontextlost", lost);
      stop.current?.();
      release?.();
    };
  }, []);
  useEffect(() => {
    if (renderer && !error) report(Math.round(performance.now()) + " ms startup");
  }, [renderer, error]);
  const disabled = !renderer || running || Boolean(error);
  const count = state.document.layers.length;
  function downloadPng() {
    if (disabled || !renderer || !count || busy.current) return;
    try {
      const bytes = renderer.png(state, outputSize);
      const link = document.createElement("a");
      link.download = `sticker-${outputSize}.png`;
      const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "image/png" });
      const url = URL.createObjectURL(blob);
      try {
        link.href = url;
        document.body.append(link);
        link.click();
        notify("PNG download requested. Check your browser’s downloads.");
      } finally {
        link.remove();
        // Mobile browsers can consume the URL after click() returns.
        setTimeout(() => URL.revokeObjectURL(url), 30_000);
      }
    } catch {
      notify("Could not export PNG. Check downloads or try a smaller size.");
    }
  }
  async function add(file: File) {
    if (disabled || !renderer || busy.current || importing.current) return;
    importing.current = true;
    run(true);
    notify("Adding image…");
    try {
      checkFileSize(file.size);
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!importing.current) return;
      if (bytes.length !== file.size) throw Error("Incomplete file. Choose another image.");
      const next = await importImage(state, bytes, renderer.decode, renderer.stage);
      if (importing.current) {
        commit(next);
        notify("");
      }
    } catch (e) {
      if (importing.current) notify(e instanceof Error && !(e instanceof DOMException)
        ? e.message : "Could not read this file. Choose another image.");
    } finally {
      importing.current = false;
      if (mounted.current) run(false);
    }
  }
  const selected = state.selectedLayerId;
  const mask = maskControls(state, panel, setPanel, commit);
  return (
    <section
      onClickCapture={(e) => {
        if (busy.current) e.stopPropagation();
      }}
    >
      <header>
        <h1>Sticker Lab</h1>
        <strong>
          {error ? "Unavailable" : renderer ? "● CanvasKit · " + renderer.backend : "Loading…"}
        </strong>
      </header>
      {error && <p role="alert">Reload to retry. {error}</p>}
      <Preview
        {...{ state, renderer: error ? undefined : renderer, canvas, commit, renders, busy, fail }}
        enabled={!disabled}
        verify={!running && fixture.current}
        tool={mask.tool}
      />
      <header>
        <b>Square canvas · {count} {count === 1 ? "layer" : "layers"}</b>
        <div className="zoom">
          <button
            disabled={disabled}
            aria-label="Zoom out"
            onClick={() => commit(adjust(state, "Zoom out"))}
          >
            −
          </button>
          <b>{Math.round(state.viewport.zoom * 100)}%</b>
          <button disabled={disabled} aria-label="Zoom in" onClick={() => commit(adjust(state, "Zoom in"))}>
            +
          </button>
        </div>
      </header>
      {!panel && <nav>
        <input type="file" hidden ref={picker} accept="image/jpeg,image/png,image/webp"
          onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void add(file);
          }} />
        <button disabled={disabled} onClick={() => picker.current?.click()}>Add image</button>
        {layerActions(state).map(({ label, disabled: unavailable, apply }) => (
          <button key={label} disabled={disabled || unavailable} onClick={() => {
            if (label === "Reset" && count && !window.confirm("Remove all layers and edits?")) return;
            notify("");
            commit(apply());
          }}>{label}</button>
        ))}
      </nav>}
      <div className="mask" role="group" aria-label="PNG export">
        {pngSizes.map(size => (
          <button key={size} disabled={disabled} aria-pressed={size === outputSize}
            onClick={() => setOutputSize(size)}>{size} × {size}</button>
        ))}
        <button disabled={disabled || !count} onClick={downloadPng}>Export PNG</button>
      </div>
      {notice && <output role="status">{notice}</output>}
      {count > 0 && <article>
        <div className="layers">
          {state.document.layers
            .slice()
            .reverse()
            .map(({ id }, i) => (
              <button
                key={id}
                disabled={disabled}
                aria-label={`${id}, layer ${count - i} of ${count}`}
                aria-pressed={id === selected}
                onClick={() => mask.select(id)}
              >
                <i className={id.startsWith("Image ") ? "photo" : id} />
                {id}
                <small>{!i ? "Top" : i === count - 1 ? "Base" : `#${count - i}`}</small>
              </button>
            ))}
        </div>
        {!panel && <div className="adjust">
          {adjustments.map(([icon, action]) => (
            <button
              key={action}
              aria-label={action}
              title={action}
              disabled={disabled || !selected}
              onClick={() => commit(adjust(state, action))}
            >
              {icon}
            </button>
          ))}
        </div>}
        {mask.rows.map((row, i) => (
          <div className="mask" key={i}>
            {row.map(({ label, press, disabled: unavailable, pressed }) => (
              <button key={label} aria-pressed={pressed} disabled={disabled || unavailable} onClick={press}>
                {label}
              </button>
            ))}
          </div>
        ))}
      </article>}
      {fixture.current && !importing.current && <>
      <header>
        {running ? stress ? "P6" : "Sampling frames…" : stats}
        <button
          disabled={disabled}
          onClick={() => {
            run(true);
            stop.current = measureFrames(
              update,
              state,
              (s) => {
                report(s);
                run(false);
              },
              (cb) => requestAnimationFrame(cb),
              (id) => cancelAnimationFrame(id),
              (s) => console.log("P6 animation", JSON.stringify(s)),
            );
          }}
        >
          Run 10s test
        </button>
      </header>
      <button disabled={disabled && !stress} onClick={evaluate}>
        {stress ? "Cancel P6" : "Run P6"}
      </button>
      {message && <output>{message}</output>}
      </>}
    </section>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
