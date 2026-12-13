import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(
  new URL("../workspace-system.css", import.meta.url),
  "utf8",
);
function tokens(selector) {
  const block = css.split(selector + " {")[1].split("}")[0];
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((match) => [
      match[1],
      match[2],
    ]),
  );
}
function luminance(color) {
  assert.match(color, /^#[\da-f]{6}$/i);
  const channels = color
    .slice(1)
    .match(/../g)
    .map((pair) => parseInt(pair, 16) / 255);
  const [r, g, b] = channels.map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const light = tokens(":root");
const dark = { ...light, ...tokens('html[data-aps-monday-theme="dark"]') };
for (const [name, theme] of Object.entries({ light, dark })) {
  test(
    "APSYNTRA " + name + " text, selection, action and focus contrast",
    () => {
      function check(a, b, minimum = 4.5) {
        function resolve(key) {
          const value = theme[key] || key;
          const hex = value.replace(
            /var\(--([\w-]+)\)/,
            (_, alias) => theme[alias],
          );
          return luminance(hex === "#fff" ? "#ffffff" : hex);
        }
        const x = resolve(a),
          y = resolve(b);
        const ratio = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
        assert.ok(ratio >= minimum, a + " on " + b + " measured " + ratio);
      }
      for (const bg of ["ws-surface", "ws-canvas", "ws-tint"]) {
        for (const fg of ["ws-ink", "ws-muted", "ws-accent"]) check(fg, bg);
        check("ws-focus", bg, 3);
      }
      check("#ffffff", "ws-action");
      check("aps-midnight", "aps-mint");
      check("aps-cyan", "aps-navy");
    },
  );
}
