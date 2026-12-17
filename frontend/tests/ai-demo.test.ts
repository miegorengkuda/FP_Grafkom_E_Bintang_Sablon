import { describe, expect, it } from "vitest";
import {
  buildDemoLogoSvg,
  DEMO_LOGO_SIZE,
  generateDemoLogo,
} from "../src/ai/demo";
import { LOGO_STYLES } from "../src/ai/types";

describe("demo logo", () => {
  it("builds an svg document", () => {
    const svg = buildDemoLogoSvg("kucing lucu", "grafis");
    expect(svg.startsWith("<svg ")).toBe(true);
    expect(svg.endsWith("</svg>")).toBe(true);
    expect(svg).toContain(`width="${DEMO_LOGO_SIZE}"`);
    expect(svg).toContain(`height="${DEMO_LOGO_SIZE}"`);
  });

  it("is deterministic", () => {
    expect(buildDemoLogoSvg("kucing lucu", "retro")).toBe(
      buildDemoLogoSvg("kucing lucu", "retro"),
    );
  });

  it("gives a different result for a different prompt", () => {
    expect(buildDemoLogoSvg("kucing lucu", "grafis")).not.toBe(
      buildDemoLogoSvg("anjing besar", "grafis"),
    );
  });

  it("gives a different result for a different style", () => {
    const shapes = LOGO_STYLES.map((style) => buildDemoLogoSvg("kucing", style));
    expect(new Set(shapes).size).toBe(LOGO_STYLES.length);
  });

  it("escapes the characters of the prompt", () => {
    const amp = String.fromCharCode(38);
    const textOf = (prompt: string) =>
      buildDemoLogoSvg(prompt, "grafis").match(/<text[^>]*>([^<]*)<\/text>/)?.[1] ??
      "";

    const quoted = textOf('kucing & "anjing"');
    expect(quoted).toContain(`${amp}amp;`);
    expect(quoted).toContain(`${amp}quot;`);
    expect(quoted).not.toContain('"anjing"');

    const angled = textOf("kucing <anjing> &");
    expect(angled).toContain(`${amp}lt;`);
    expect(angled).toContain(`${amp}gt;`);
    expect(angled).toContain(`${amp}amp;`);
    expect(angled).not.toContain("<anjing>");
  });

  it("uses at most three words of the prompt", () => {
    const svg = buildDemoLogoSvg("kucing lucu Immutable Very Long", "grafis");
    const text = svg.match(/<text[^>]*>([^<]*)<\/text>/)?.[1] ?? "";
    expect(text).toContain("KUCING LUCU IMMUT");
    expect(text).not.toContain("VERY LONG");
  });

  it("uses a default label for an empty prompt", () => {
    expect(buildDemoLogoSvg("   ", "grafis")).toContain("LOGO");
  });

  it("returns a data url", () => {
    const url = generateDemoLogo("kucing", "retro");
    expect(url.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
    const decoded = decodeURIComponent(url.split(",")[1] ?? "");
    expect(decoded.startsWith("<svg ")).toBe(true);
  });

  it("produces a small payload that is safe for local storage", () => {
    expect(generateDemoLogo("kucing lucu", "grafis").length).toBeLessThan(2048);
  });
});
