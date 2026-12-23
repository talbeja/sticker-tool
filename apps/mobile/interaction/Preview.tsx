import { useEffect, useLayoutEffect, useState, useRef, type RefObject } from "react";
import { AppState, Text, View, type GestureResponderEvent } from "react-native";
import type { SkPicture } from "@shopify/react-native-skia";
import type { EditorSession, TouchFrame } from "@sticker/editor-core";
import { interaction, overlay, type BrushPreview, type MaskTool } from "@sticker/editor-core/demo";
import { nativeRenderer, SkiaPictureView } from "../rendering/native.ts";

export function Preview({
  renderer,
  size,
  running,
  state,
  commit,
  renders,
  lock,
  verify,
  tool,
}: {
  renderer: ReturnType<typeof nativeRenderer>;
  size: number;
  running: boolean;
  state: EditorSession;
  commit: (s: EditorSession) => void;
  renders: RefObject<number>;
  lock: (busy: boolean) => void;
  verify: boolean;
  tool: MaskTool;
}) {
  const [pic, setPic] = useState<SkPicture>();
  const [draft, setDraft] = useState<EditorSession>();
  const [brush, setBrush] = useState<BrushPreview>();
  const committed = useRef(state);
  const held = useRef(false);
  useLayoutEffect(() => {
    committed.current = state;
  }, [state]);
  const [input] = useState(() => {
    let initial = 0;
    const controller = interaction(
      (s, stroke) => {
        setBrush(stroke);
        setDraft(s === committed.current ? undefined : s);
      },
      (s) => {
        setDraft(undefined);
        setBrush(undefined);
        commit(s);
      },
      (cb) => requestAnimationFrame(cb),
      (id) => cancelAnimationFrame(id),
      (stats) => console.log("Gesture", stats, "shell updates", renders.current - initial),
    );
    return {
      begin() {
        initial = renders.current;
        held.current = true;
        lock(true);
      },
      controller,
      cancel() {
        controller.cancel();
        setBrush(undefined);
        setDraft(undefined);
        // Only release the lock this controller acquired; a parent-driven
        // lock (for example an in-flight import) must stay in place.
        if (held.current) {
          held.current = false;
          lock(false);
        }
      },
    };
  });
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (s) => {
      if (s !== "active") input.cancel();
    });
    return () => {
      subscription.remove();
      input.cancel();
    };
  }, [input, size, running, tool]);
  const current = draft ?? state;
  useLayoutEffect(() => {
    const bypass = tool === "Original" ? current.selectedLayerId ?? undefined : undefined;
    setPic(renderer.render(current, verify && !draft && !brush, size, brush, bypass));
  }, [renderer, current, draft, verify, size, brush, tool]);
  useEffect(() => () => pic?.dispose(), [pic]);
  function send(e: GestureResponderEvent, phase: TouchFrame["phase"]) {
    if (running) return;
    const { touches, changedTouches } = e.nativeEvent;
    const points = phase === "up" ? [...touches, ...changedTouches] : touches;
    input.controller.input(state, {
      phase,
      size,
      contacts: points.map((p) => ({
        id: String(p.identifier),
        x: p.locationX,
        y: p.locationY,
      })),
    }, tool);
    if (phase === "up" && !touches.length && held.current) {
      held.current = false;
      lock(false);
    }
  }
  const box = tool ? undefined : overlay(current, size);
  return (
    <View
      testID="sticker-canvas"
      style={{ width: size, height: size, borderRadius: 22, overflow: "hidden" }}
      onStartShouldSetResponder={() => !running}
      onResponderGrant={() => {
        input.begin();
        return true;
      }}
      onResponderTerminationRequest={() => false}
      onResponderTerminate={input.cancel}
      onTouchStart={(e) => send(e, "down")}
      onTouchMove={(e) => send(e, "move")}
      onTouchEnd={(e) => send(e, "up")}
      onTouchCancel={input.cancel}
    >
      <View pointerEvents="none">
        <SkiaPictureView picture={pic} style={{ width: size, height: size, backgroundColor: "white" }} />
        {brush && (
          <View style={{
            position: "absolute", left: brush.cursor.left, top: brush.cursor.top,
            width: brush.cursor.diameter, height: brush.cursor.diameter,
            borderRadius: brush.cursor.diameter / 2, borderWidth: 2, borderColor: "#244dc9",
            backgroundColor: "#ffffff55",
          }} />
        )}
        {box?.lines.map(({ angle, ...line }, i) => (
          <View
            key={i}
            style={{
              ...line,
              position: "absolute",
              height: 2,
              backgroundColor: "#305de7",
              transform: [{ rotate: angle }],
            }}
          />
        ))}
        {box?.handles.map(({ icon, x, y }, i) => (
          <View
            accessible={false}
            key={icon}
            style={{
              position: "absolute",
              left: x - 16,
              top: y - 16,
              width: 32,
              height: 32,
              backgroundColor: "#305de7",
              borderRadius: i ? 9 : 16,
              borderColor: "white",
              borderWidth: 2,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ fontWeight: "700", fontSize: 21, color: "white", lineHeight: 26 }}>{icon}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
