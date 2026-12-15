import { squareFixture } from "@sticker/editor-core";
import { createRoot } from "react-dom/client";

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");

createRoot(root).render(
  <>
    <h1>Fixture dimensions</h1>
    <p>{squareFixture.width} × {squareFixture.height}</p>
  </>,
);
