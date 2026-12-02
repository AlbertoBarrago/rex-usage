import type { Key } from "ink";

/** A plain printable key, used when replaying batched input. Typed as `Key` so new Ink fields fail the build. */
export const NO_KEY: Key = {
  upArrow: false,
  downArrow: false,
  leftArrow: false,
  rightArrow: false,
  pageDown: false,
  pageUp: false,
  home: false,
  end: false,
  return: false,
  escape: false,
  ctrl: false,
  shift: false,
  tab: false,
  backspace: false,
  delete: false,
  meta: false,
  super: false,
  hyper: false,
  capsLock: false,
  numLock: false,
};

/**
 * Control characters Ink leaves inside a multi-char chunk (it splits escape
 * sequences, but not `\t` or `\r`, since those can appear in pasted text),
 * mapped to the key Ink reports when they arrive alone.
 */
const CONTROL: Readonly<Record<string, Partial<Key>>> = {
  "\t": { tab: true },
  "\r": { return: true },
  "\b": { backspace: true },
  "\x7f": { backspace: true },
};

/**
 * Splits a multi-char input chunk (key repeat, `rex send jjj`, a fast double
 * `tab`) into single keypresses, matching what Ink would report for each
 * character on its own: control characters get their key flag and empty input.
 */
export function splitChunk(input: string): Array<{ input: string; key: Key }> {
  return [...input].map((ch) => {
    const control = CONTROL[ch];
    return control ? { input: "", key: { ...NO_KEY, ...control } } : { input: ch, key: NO_KEY };
  });
}
