import { squareFixture } from "@sticker/editor-core";
import { registerRootComponent } from "expo";
import { StyleSheet, Text, View } from "react-native";

function App() {
  return (
    <View style={styles.screen}>
      <Text accessibilityRole="header" style={styles.heading}>Fixture dimensions</Text>
      <Text style={styles.dimensions}>{squareFixture.width} × {squareFixture.height}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    gap: 8,
    backgroundColor: "#f5f8fc",
  },
  heading: { fontSize: 18, color: "#283b52" },
  dimensions: { fontSize: 40, fontWeight: "700", color: "#164d92" },
});

registerRootComponent(App);
