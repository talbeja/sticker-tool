import { nativeRenderer } from "./rendering/native.ts";
import { registerRootComponent } from "expo";
import { useEffect, useState, useRef, Component, type ReactNode } from "react";
import { Pressable, ScrollView, StatusBar, Text, View, useWindowDimensions } from "react-native";
import type { EditorSession } from "@sticker/editor-core";
import {
  actions,
  adjust,
  adjustments,
  changeDemo,
  demoSession,
  benchmark,
  measureFrames,
  maskControls,
  type MaskPanel,
} from "@sticker/editor-core/demo";
import { Preview } from "./interaction/Preview.tsx";
const started = performance.now();
const ink = "#152449",
  blue = "#305de7";

function App() {
  const { width, height } = useWindowDimensions();
  const size = Math.min(440, width - (width <= 390 ? 28 : 48));
  const [state, update] = useState(demoSession);
  const [panel, setPanel] = useState<MaskPanel>(null);
  const [renderer] = useState(nativeRenderer);
  useEffect(() => () => renderer.dispose(), [renderer]);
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
    }
  }
  const [running, run] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const busy = useRef(false),
    fixture = useRef(true),
    renders = useRef(0);
  renders.current++;
  const [lock] = useState(() => (active: boolean) => {
    busy.current = active;
    scroll.current?.setNativeProps({ scrollEnabled: !active });
  });
  const [commit] = useState(() => (s: EditorSession) => {
    fixture.current = false;
    update(s);
  });
  const mask = maskControls(state, panel, setPanel, commit);
  function control(icon: string, label: string, press: () => void, enabled = true) {
    return (
      <Pressable
        key={label}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !enabled || running }}
        disabled={!enabled || running}
        onPress={() => {
          if (!busy.current) press();
        }}
        style={({ pressed }) => ({
          height: 44,
          alignItems: "center",
          justifyContent: "center",
          flex: 1,
          opacity: !enabled || running || pressed ? 0.45 : 1,
        })}
      >
        <Text style={{ color: blue, fontSize: 21, fontWeight: "600" }}>{icon}</Text>
      </Pressable>
    );
  }
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);
  const [stats, report] = useState("Measuring startup…");
  useEffect(() => {
    const id = requestAnimationFrame(() => report(Math.round(performance.now() - started) + " ms startup"));
    return () => cancelAnimationFrame(id);
  }, []);
  function button(title: string, icon: string, press: () => void, primary = false) {
    return (
      <Pressable
        key={title}
        accessibilityRole="button"
        accessibilityLabel={title}
        disabled={running}
        onPress={() => {
          if (!busy.current) press();
        }}
        style={({ pressed }) => ({
          flex: 1,
          backgroundColor: primary ? blue : "white",
          alignItems: "center",
          borderRadius: 16,
          paddingVertical: 14,
          gap: 6,
          opacity: pressed || running ? 0.6 : 1,
        })}
      >
        <Text style={{ fontSize: 23, lineHeight: 26, color: primary ? "white" : blue }}>{icon}</Text>
        <Text style={{ fontSize: 13, fontWeight: "600", color: primary ? "white" : ink }}>{title}</Text>
      </Pressable>
    );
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
          {...{ size, state, running, lock, commit, renders }}
          verify={!running && fixture.current}
          tool={mask.tool}
        />
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ color: ink, fontWeight: "600", fontSize: width <= 390 ? 12 : 14 }}>
            256 × 256 px · 2 layers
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
        <View style={{ padding: 8, backgroundColor: "white", borderRadius: 18, gap: 4 }}>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {state.document.layers
              .slice()
              .reverse()
              .map(({ id }, i) => {
                const selected = id === state.selectedLayerId;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    accessibilityState={{ selected, disabled: running }}
                    accessibilityLabel={id + (i ? ", bottom layer" : ", top layer")}
                    disabled={running}
                    onPress={() => {
                      if (!busy.current) mask.select(id);
                    }}
                    style={{
                      flex: 1,
                      flexDirection: "row",
                      gap: 8,
                      height: 46,
                      alignItems: "center",
                      justifyContent: "center",
                      borderWidth: 2,
                      borderColor: selected ? blue : "transparent",
                      borderRadius: 12,
                      backgroundColor: selected ? "#e8eeff" : "#f3f6fd",
                    }}
                  >
                    <View
                      style={{
                        backgroundColor: id === "Cloud" ? "#68baff" : "#ffbf36",
                        width: 19,
                        height: 19,
                        borderRadius: 6,
                      }}
                    />
                    <Text style={{ color: selected ? "#244dc9" : ink, fontWeight: "700", fontSize: 15 }}>
                      {id}
                    </Text>
                    <Text style={{ color: "#546381", fontSize: 12 }}>{i ? "Bottom" : "Top"}</Text>
                  </Pressable>
                );
              })}
          </View>
          {!panel && (width <= 390 ? [adjustments.slice(0, 4), adjustments.slice(4)] : [adjustments]).map(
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
              {row.map(({ label, press, disabled, pressed }) => (
                <Pressable
                  key={label}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: pressed, disabled: running || disabled }}
                  disabled={running || disabled}
                  onPress={() => { if (!busy.current) press(); }}
                  style={{
                    minHeight: 44, flex: 1, alignItems: "center", justifyContent: "center",
                    borderRadius: 12, backgroundColor: pressed ? blue : "#edf2ff",
                    opacity: running || disabled ? 0.6 : 1,
                  }}
                >
                  <Text style={{ fontSize: width < 360 ? 12 : 14, color: pressed ? "white" : blue, fontWeight: "700" }}>
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>
          ))}
        </View>
        {!panel && <View style={{ flexDirection: "row", gap: 7 }}>
          {actions.map((a, i) =>
            button(
              a,
              ["⇅", "↻", "⊕", "⟲"][i],
              () => {
                if (a === "Reset") fixture.current = true;
                update(changeDemo(state, a));
              },
              i === 0,
            ),
          )}
        </View>}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ color: "#596987" }}>{running ? stress ? "P6" : "Sampling frames…" : stats}</Text>
          <Pressable
            accessibilityRole="button"
            disabled={running}
            hitSlop={10}
            onPress={() => {
              if (busy.current) return;
              run(true);
              stop.current = measureFrames(
                update,
                state,
                (s) => {
                  report(s);
                  run(false);
                },
                requestAnimationFrame,
                cancelAnimationFrame,
                (s) => console.log("P6 animation", JSON.stringify(s)),
              );
            }}
          >
            <Text style={{ color: blue, fontWeight: "700" }}>Run 10s test</Text>
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" disabled={running && !stress} onPress={evaluate}
          style={{minHeight:44,justifyContent:"center"}}>
          <Text style={{ color: blue }}>{stress ? "Cancel P6" : "Run P6"}</Text>
        </Pressable>
        {!!message && <Text accessibilityLiveRegion="polite">{message}</Text>}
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
