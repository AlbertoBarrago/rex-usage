import assert from "node:assert/strict";
import { test } from "node:test";
import { NO_KEY, splitChunk } from "../src/ui/keys.js";

test("splitChunk keeps printable chars as plain keys", () => {
  assert.deepEqual(splitChunk("jj"), [
    { input: "j", key: NO_KEY },
    { input: "j", key: NO_KEY },
  ]);
});

test("splitChunk maps control chars to the key Ink reports for them alone", () => {
  assert.deepEqual(splitChunk("\t\t"), [
    { input: "", key: { ...NO_KEY, tab: true } },
    { input: "", key: { ...NO_KEY, tab: true } },
  ]);
  assert.deepEqual(
    splitChunk("j\r\x7f\b").map((k) => [k.input, k.key.return, k.key.backspace]),
    [["j", false, false], ["", true, false], ["", false, true], ["", false, true]],
  );
});
