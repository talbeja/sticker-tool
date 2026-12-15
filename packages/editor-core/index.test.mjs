import assert from "node:assert/strict";
import test from "node:test";
import { squareFixture } from "./index.ts";

test("the square fixture is 256 pixels wide and 256 pixels high", () => {
  assert.equal(squareFixture.width, 256);
  assert.equal(squareFixture.height, 256);
});
