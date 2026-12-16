import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import postcss from "postcss";

const sheet = postcss.parse(readFileSync("src/styles/styles.css", "utf8"));

function luminance(hex: string) {
  assert.match(hex, /^#[\da-f]{6}$/i);
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

for (const theme of [":root", "body.dark"]) {
  test(`${theme} 본문과 상태 색상 및 입력 경계의 대비를 유지한다`, () => {
    const tokens = new Map<string, string>();
    sheet.walkRules(theme, (rule) => {
      rule.walkDecls(/^--/, ({ prop, value }) => { tokens.set(prop, value); });
    });
    for (const background of ["--paper", "--surface", "--sunken"]) {
      for (const foreground of ["--ink", "--ink-2", "--ink-3", "--alert", "--success", "--warning", "--control-line"]) {
        const a = luminance(tokens.get(background) ?? "");
        const b = luminance(tokens.get(foreground) ?? "");
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        const minimum = foreground === "--control-line" ? 3 : 4.5;
        assert.ok(ratio >= minimum, `${foreground} / ${background} 대비 ${ratio.toFixed(2)} < ${minimum}`);
      }
    }
  });
}
