import { nativeRenderer } from "./rendering/native.ts";
import { registerRootComponent } from "expo";
import { useEffect, useState, useRef, Component, type ReactNode } from "react";
import { Alert, Pressable, ScrollView, StatusBar, Text, View, useWindowDimensions } from "react-native";
import { pngSizes, type EditorSession } from "@sticker/editor-core";
import {
  adjust,
  adjustments,
  benchmark,
  demoSession,
  importImage,
  layerActions,
  maskControls,
  measureFrames,
  type MaskPanel,
} from "@sticker/editor-core/demo";
import { decodeImage } from "./importing/decode.ts";
import { pickImageFile, readImageFile } from "./importing/pick.ts";
import { Preview } from "./interaction/Preview.tsx";
import { pickSaveDirectory, writePngFile } from "./savePng.ts";
const started = performance.now();
const ink = "#152449",
  blue = "#305de7";
type Status = { text: string; error?: boolean };
type LayerAction = ReturnType<typeof layerActions>[number];
type PngSize = (typeof pngSizes)[number];

function formatBytes(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function App() {
  const { width, height } = useWindowDimensions();
  const size = Math.min(440, width - (width <= 390 ? 28 : 48));
  const [state, update] = useState(demoSession);
  const [panel, setPanel] = useState<MaskPanel>(null);
  const [renderer] = useState(nativeRenderer);
  const [stress, setStress] = useState(false);
  const [message, setMessage] = useState("");
  const [running, run] = useState(false);
  const [fixture, setFixture] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState<Status | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<Status | null>(null);
  const [exportSize, setExportSize] = useState<PngSize>(2048);
  const [stats, report] = useState("Measuring startup…");
  const scroll = useRef<ScrollView>(null);
  const stop = useRef<() => void>(undefined);
  const busy = useRef(false);
  const renders = useRef(0);
  const mounted = useRef(true);
  const operation = useRef(0);
  const importingRef = useRef(false);
  const exportingRef = useRef(false);
  const stateRef = useRef(state);
  const locked = running || importing || exporting;
  stateRef.current = state;
  renders.current++;
  const [lock] = useState(() => (active: boolean) => {
    busy.current = active;
    try {
      scroll.current?.setNativeProps({ scrollEnabled: !active });
    } catch {
      // Already unmounted or detached.
    }
  });
  const [commit] = useState(() => (s: EditorSession) => {
    operation.current++;
    stateRef.current = s;
    setFixture(false);
    setImportStatus(null);
    setExportStatus(null);
    update(s);
  });
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      operation.current++;
      importingRef.current = false;
      exportingRef.current = false;
      renderer.dispose();
      stop.current?.();
    };
  }, [renderer]);
  useEffect(() => {
    const id = requestAnimationFrame(() => report(Math.round(performance.now() - started) + " ms startup"));
    return () => cancelAnimationFrame(id);
  }, []);
  const mask = maskControls(state, panel, setPanel, commit);
  const layers = state.document.layers;
  const layerCount = layers.length;
  const layerInfo = layerCount === 0 ? "empty" : layerCount === 1 ? "1 layer" : layerCount + " layers";
  const exportOff = locked || layerCount === 0;

  function control(icon: string, label: string, press: () => void, enabled = true) {
    const disabled = !enabled || locked;
    return (
      <Pressable
        key={label}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => {
          if (!busy.current) press();
        }}
        style={({ pressed }) => ({
          height: 44,
          alignItems: "center",
          justifyContent: "center",
          flex: 1,
          opacity: disabled || pressed ? 0.45 : 1,
        })}
      >
        <Text style={{ color: blue, fontSize: 21, fontWeight: "600" }}>{icon}</Text>
      </Pressable>
    );
  }

  async function evaluate() {
    if (stress) return stop.current?.();
    if (busy.current || locked || !fixture) return;
    let cancelled = false;
    stop.current = () => {
      cancelled = true;
    };
    setStress(true);
    run(true);
    try {
      const result = await benchmark(
        renderer.stress,
        setMessage,
        () => cancelled,
        () => renders.current,
        () => new Promise((resolve) => requestAnimationFrame(() => resolve())),
        () => performance.now(),
        (summary) => console.log("P6", summary),
      );
      setMessage(result);
    } catch (e) {
      setMessage("P6 stopped " + String(e));
    } finally {
      stop.current = undefined;
      setStress(false);
      run(false);
    }
  }

  function runFrameTest() {
    if (busy.current || locked || !fixture) return;
    run(true);
    stop.current = measureFrames(
      update,
      state,
      (s) => {
        report(s);
        stop.current = undefined;
        run(false);
      },
      requestAnimationFrame,
      cancelAnimationFrame,
      (s) => console.log("P6 animation", JSON.stringify(s)),
    );
  }

  async function addImage() {
    if (busy.current || locked || importingRef.current) return;
    const token = ++operation.current;
    const base = stateRef.current;
    const current = () => mounted.current && operation.current === token;
    importingRef.current = true;
    lock(true);
    setImporting(true);
    setMessage("");
    setExportStatus(null);
    setImportStatus({ text: "Choose a local image…" });
    try {
      const picked = await pickImageFile();
      if (!current()) return;
      if (!picked) {
        setImportStatus({ text: "Import cancelled." });
        return;
      }
      setImportStatus({ text: "Reading selected image…" });
      const bytes = await readImageFile(picked);
      if (!current()) return;
      setImportStatus({ text: "Adding image…" });
      const next = await importImage(base, bytes, decodeImage, (layer) => {
        if (!current() || stateRef.current !== base) throw new Error("Import cancelled.");
        renderer.stage(layer);
      });
      if (!current() || stateRef.current !== base) return;
      stateRef.current = next;
      setFixture(false);
      setPanel(null);
      update(next);
      setImportStatus({ text: "Image added." });
    } catch (error) {
      if (!current()) return;
      const text = error instanceof Error && error.message
        ? error.message
        : "Could not add this image. Try another one.";
      setImportStatus({ text, error: true });
    } finally {
      importingRef.current = false;
      if (mounted.current) {
        setImporting(false);
        lock(false);
      }
    }
  }

  async function exportPng() {
    if (busy.current || locked || exportingRef.current) return;
    const token = ++operation.current;
    const current = () => mounted.current && operation.current === token;
    const size = exportSize;
    exportingRef.current = true;
    lock(true);
    setExporting(true);
    setImportStatus(null);
    setExportStatus({ text: "Choose where to save the PNG…" });
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (!current()) return;
      const directory = await pickSaveDirectory();
      if (!current()) return;
      if (!directory) {
        setExportStatus({ text: "Export cancelled." });
        return;
      }
      setExportStatus({ text: `Rendering ${size} × ${size} PNG…` });
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (!current()) return;
      const bytes = renderer.png(stateRef.current, size);
      if (!current()) return;
      setExportStatus({ text: "Saving PNG…" });
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (!current()) return;
      const saved = writePngFile(directory, bytes, size);
      if (!current()) return;
      setExportStatus({ text: `Saved ${saved.name} · ${formatBytes(saved.bytes)}.` });
    } catch (error) {
      if (!current()) return;
      const text =
        error instanceof Error && error.message
          ? error.message
          : "Could not export this sticker. Try again.";
      setExportStatus({ text, error: true });
    } finally {
      exportingRef.current = false;
      if (mounted.current) {
        setExporting(false);
        lock(false);
      }
    }
  }

  function applyLayerAction(action: LayerAction) {
    if (busy.current || locked) return;
    if (action.label === "Reset") {
      if (!state.document.layers.length) return;
      Alert.alert(
        "Reset layers?",
        "This removes all layers and edits from the session. This can't be undone.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Reset",
            style: "destructive",
            onPress: () => {
              if (busy.current || !mounted.current) return;
              const reset = layerActions(stateRef.current).find((item) => item.label === "Reset");
              if (!reset) return;
              commit(reset.apply());
              setPanel(null);
              setMessage("");
              setImportStatus({ text: "All layers cleared." });
            },
          },
        ],
      );
      return;
    }
    commit(action.apply());
    setPanel(null);
    setImportStatus(
      action.label === "Remove"
        ? { text: "Selected layer removed." }
        : null,
    );
  }

  function positionLabel(index: number, total: number) {
    if (total === 1) return "only layer";
    if (index === 0) return "top layer";
    if (index === total - 1) return "bottom layer";
    return "layer " + (total - index) + " of " + total;
  }

  return (
    <ScrollView
      ref={scroll}
      style={{ backgroundColor: "#f3f6fd" }}
      contentContainerStyle={{
        minHeight: height,
        paddingTop: 46,
        paddingBottom: 48,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <StatusBar barStyle="dark-content" />
      <View style={{ width: size, gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ color: ink, fontSize: 30, letterSpacing: -1, fontWeight: "800" }}>
            Sticker Lab
          </Text>
          <Text
            style={{
              color: "#116954",
              backgroundColor: "#dcf6ed",
              padding: 9,
              borderRadius: 18,
              fontWeight: "600",
            }}
          >
            ● Skia
          </Text>
        </View>
        <Preview
          renderer={renderer}
          {...{ size, state, lock, commit, renders }}
          running={locked}
          verify={!locked && fixture}
          tool={mask.tool}
        />
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text
            style={{
              color: ink,
              fontWeight: "600",
              fontSize: width <= 390 ? 12 : 14,
              flexShrink: 1,
              marginRight: 8,
            }}
          >
            {state.document.width} × {state.document.height} document units · {layerInfo}
          </Text>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: "white",
              borderRadius: 14,
              width: 124,
            }}
          >
            {control("−", "Zoom out", () => commit(adjust(state, "Zoom out")))}
            <Text style={{ color: blue, fontWeight: "700", textAlign: "center", minWidth: 44 }}>
              {Math.round(state.viewport.zoom * 100)}%
            </Text>
            {control("+", "Zoom in", () => commit(adjust(state, "Zoom in")))}
          </View>
        </View>
        <Pressable
          testID="add-image"
          accessibilityRole="button"
          accessibilityLabel={importing ? "Adding image" : "Add image"}
          accessibilityState={{ disabled: locked, busy: importing }}
          disabled={locked}
          onPress={() => {
            if (!busy.current) addImage();
          }}
          style={({ pressed }) => ({
            minHeight: 48,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: blue,
            borderRadius: 14,
            opacity: locked || pressed ? 0.6 : 1,
          })}
        >
          <Text style={{ color: "white", fontWeight: "800", fontSize: 16 }}>
            {importing ? "Adding image…" : "Add image"}
          </Text>
        </Pressable>
        {!!importStatus && (
          <Text
            testID="import-status"
            accessibilityLiveRegion="polite"
            style={{ color: importStatus.error ? "#9b2c2c" : "#445573", fontSize: 13 }}
          >
            {importStatus.text}
          </Text>
        )}
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <View
            style={{
              flexDirection: "row",
              backgroundColor: "white",
              borderRadius: 14,
              padding: 3,
              gap: 2,
            }}
          >
            {pngSizes.map((size) => {
              const selected = exportSize === size;
              const off = locked;
              return (
                <Pressable
                  key={size}
                  testID={"export-size-" + size}
                  accessibilityRole="radio"
                  accessibilityLabel={size + " by " + size + " pixels"}
                  accessibilityState={{ checked: selected, disabled: off }}
                  disabled={off}
                  onPress={() => {
                    if (!busy.current) setExportSize(size);
                  }}
                  style={{
                    minHeight: 42,
                    minWidth: 58,
                    paddingHorizontal: 6,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 11,
                    borderWidth: 2,
                    borderColor: selected ? blue : "transparent",
                    backgroundColor: selected ? "#e8eeff" : "transparent",
                    opacity: off ? 0.45 : 1,
                  }}
                >
                  <Text
                    style={{
                      color: selected ? "#244dc9" : "#445573",
                      fontWeight: "700",
                      fontSize: 13,
                    }}
                  >
                    {size} px
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            testID="export-png"
            accessibilityRole="button"
            accessibilityLabel={exporting ? "Saving PNG" : "Export PNG"}
            accessibilityHint={
              "Saves a transparent " + exportSize + " by " + exportSize + " pixel PNG to a folder you choose"
            }
            accessibilityState={{ disabled: exportOff, busy: exporting }}
            disabled={exportOff}
            onPress={() => {
              if (!busy.current) exportPng();
            }}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: ink,
              borderRadius: 14,
              opacity: exportOff || pressed ? 0.55 : 1,
            })}
          >
            <Text style={{ color: "white", fontWeight: "800", fontSize: 15 }}>
              {exporting ? "Saving PNG…" : "Export PNG"}
            </Text>
          </Pressable>
        </View>
        {!!exportStatus && (
          <Text
            testID="export-status"
            accessibilityLiveRegion="polite"
            style={{ color: exportStatus.error ? "#9b2c2c" : "#445573", fontSize: 13 }}
          >
            {exportStatus.text}
          </Text>
        )}
        <View style={{ padding: 8, backgroundColor: "white", borderRadius: 18, gap: 4 }}>
          {layerCount === 0 ? (
            <Text style={{ color: "#596987", fontSize: 13, paddingVertical: 10, paddingHorizontal: 4 }}>
              No layers. Add an image to start.
            </Text>
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {layers
                .slice()
                .reverse()
                .map((layer, i) => {
                  const selected = layer.id === state.selectedLayerId;
                  const role = positionLabel(i, layerCount);
                  const short = layerCount === 1 ? "Only" : i === 0 ? "Top" : i === layerCount - 1 ? "Bottom" : "#" + (layerCount - i);
                  return (
                    <Pressable
                      key={layer.id}
                      testID={"layer-" + layer.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected, disabled: locked }}
                      accessibilityLabel={
                        layer.id + ", " + role + ", " + layer.source.width + " × " + layer.source.height + " pixels"
                      }
                      accessibilityHint="Selects this layer"
                      disabled={locked}
                      onPress={() => {
                        if (!busy.current) mask.select(layer.id);
                      }}
                      style={{
                        flexGrow: 1,
                        flexBasis: "45%",
                        minWidth: 92,
                        flexDirection: "row",
                        gap: 8,
                        minHeight: 46,
                        paddingHorizontal: 6,
                        alignItems: "center",
                        justifyContent: "center",
                        borderWidth: 2,
                        borderColor: selected ? blue : "transparent",
                        borderRadius: 12,
                        backgroundColor: selected ? "#e8eeff" : "#f3f6fd",
                        opacity: locked ? 0.6 : 1,
                      }}
                    >
                      <View
                        style={{
                          backgroundColor: layer.id === "Sun" ? "#ffbf36" : layer.id === "Cloud" ? "#68baff" : blue,
                          width: 19,
                          height: 19,
                          borderRadius: 6,
                          flexShrink: 0,
                        }}
                      />
                      <Text
                        numberOfLines={1}
                        style={{ color: selected ? "#244dc9" : ink, fontWeight: "700", fontSize: 14, flexShrink: 1 }}
                      >
                        {layer.id}
                      </Text>
                      <Text style={{ color: "#546381", fontSize: 12 }}>{short}</Text>
                    </Pressable>
                  );
                })}
            </View>
          )}
          {!panel &&
            (width <= 390 ? [adjustments.slice(0, 4), adjustments.slice(4)] : [adjustments]).map(
              (row, i) => (
                <View key={i} style={{ flexDirection: "row" }}>
                  {row.map(([icon, name]) =>
                    control(icon, name, () => commit(adjust(state, name)), !!state.selectedLayerId),
                  )}
                </View>
              ),
            )}
          {mask.rows.map((row, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 6 }}>
              {row.map(({ label, press, disabled, pressed }) => {
                const off = locked || disabled;
                return (
                  <Pressable
                    key={label}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityState={{ selected: pressed, disabled: off }}
                    disabled={off}
                    onPress={() => {
                      if (!busy.current) press();
                    }}
                    style={{
                      minHeight: 44,
                      flex: 1,
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: 12,
                      backgroundColor: pressed ? blue : "#edf2ff",
                      opacity: off ? 0.6 : 1,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: width < 360 ? 12 : 14,
                        color: pressed ? "white" : blue,
                        fontWeight: "700",
                      }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: 7 }}>
          {layerActions(state).map((action) => {
            const off = locked || action.disabled;
            const a11y =
              action.label === "Raise"
                ? "Raise selected layer"
                : action.label === "Lower"
                  ? "Lower selected layer"
                  : action.label === "Remove"
                    ? "Remove selected layer"
                    : "Reset all layers to empty";
            return (
              <Pressable
                key={action.label}
                testID={"layer-action-" + action.label.toLowerCase()}
                accessibilityRole="button"
                accessibilityLabel={a11y}
                accessibilityState={{ disabled: off }}
                disabled={off}
                onPress={() => applyLayerAction(action)}
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 46,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: action.label === "Reset" ? "#fff1f0" : "white",
                  borderRadius: 14,
                  opacity: off || pressed ? 0.45 : 1,
                })}
              >
                <Text
                  style={{
                    color: action.label === "Reset" ? "#a4262c" : blue,
                    fontWeight: "700",
                    fontSize: width <= 360 ? 12 : 14,
                  }}
                >
                  {action.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {fixture && (
          <>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ color: "#596987" }}>
                {running ? (stress ? "P6" : "Sampling frames…") : stats}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Run 10 second test"
                disabled={running || importing || exporting}
                hitSlop={10}
                onPress={() => {
                  if (busy.current) return;
                  runFrameTest();
                }}
              >
                <Text style={{ color: blue, fontWeight: "700", opacity: running || importing || exporting ? 0.45 : 1 }}>
                  Run 10s test
                </Text>
              </Pressable>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={stress ? "Cancel P6" : "Run P6"}
              disabled={importing || exporting || (running && !stress)}
              onPress={evaluate}
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <Text style={{ color: blue }}>{stress ? "Cancel P6" : "Run P6"}</Text>
            </Pressable>
            {!!message && <Text accessibilityLiveRegion="polite">{message}</Text>}
          </>
        )}
      </View>
    </ScrollView>
  );
}

class Root extends Component<object, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render(): ReactNode {
    return this.state.error ? (
      <Text style={{ margin: 50 }}>Skia failed. Reload to retry. {String(this.state.error)}</Text>
    ) : (
      <App />
    );
  }
}
registerRootComponent(Root);
