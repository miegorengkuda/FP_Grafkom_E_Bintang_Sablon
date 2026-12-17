import { DEFAULT_LOGO_STYLE, type LogoStyle } from "./types";

/** Edge length of the demo artwork, in pixels. */
export const DEMO_LOGO_SIZE = 512;

interface DemoPalette {
  readonly background: string;
  readonly foreground: string;
  readonly accent: string;
}

const FALLBACK_PALETTE: DemoPalette = {
  background: "#12263a",
  foreground: "#f4f1de",
  accent: "#e85d04",
};

const PALETTES: readonly DemoPalette[] = [
  { background: "#12263a", foreground: "#f4f1de", accent: "#e85d04" },
  { background: "#1b4332", foreground: "#f1faee", accent: "#d00000" },
  { background: "#3d348b", foreground: "#f8f4f4", accent: "#f7b801" },
  { background: "#22223b", foreground: "#f2e9e4", accent: "#c9ada7" },
  { background: "#0b525b", foreground: "#eefbf3", accent: "#ff6700" },
];

/**
 * Builds a logo locally, without calling any service. It is the fallback used
 * when the AI endpoint is unavailable, so the customer still gets artwork.
 *
 * The result is deterministic: the same prompt and style always produce the
 * same logo.
 */
export function buildDemoLogoSvg(
  prompt: string,
  style: LogoStyle = DEFAULT_LOGO_STYLE,
): string {
  const palette = pickPalette(prompt);
  const label = buildLabel(prompt);
  const fontSize = labelFontSize(label);

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${DEMO_LOGO_SIZE}" height="${DEMO_LOGO_SIZE}" viewBox="0 0 ${DEMO_LOGO_SIZE} ${DEMO_LOGO_SIZE}">`,
    buildShape(style, palette),
    `<text x="256" y="${labelBaseline(style)}" text-anchor="middle" font-family="Verdana,DejaVu Sans,sans-serif" font-size="${fontSize}" font-weight="700" letter-spacing="2" fill="${palette.foreground}">${escapeXml(label)}</text>`,
    "</svg>",
  ].join("");
}

/** Builds the demo logo and returns it as a data URL. */
export function generateDemoLogo(
  prompt: string,
  style: LogoStyle = DEFAULT_LOGO_STYLE,
): string {
  const svg = buildDemoLogoSvg(prompt, style);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function pickPalette(prompt: string): DemoPalette {
  const index = hash(prompt) % PALETTES.length;
  return PALETTES[index] ?? FALLBACK_PALETTE;
}

/** FNV-1a, so the palette only depends on the prompt. */
function hash(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function buildShape(style: LogoStyle, palette: DemoPalette): string {
  switch (style) {
    case "retro":
      return [
        `<circle cx="256" cy="256" r="176" fill="${palette.background}"/>`,
        `<circle cx="256" cy="256" r="150" fill="none" stroke="${palette.accent}" stroke-width="10"/>`,
      ].join("");
    case "geometris":
      return [
        `<polygon points="256,72 424,164 424,348 256,440 88,348 88,164" fill="${palette.background}"/>`,
        `<polygon points="256,150 344,202 344,310 256,362 168,310 168,202" fill="${palette.accent}"/>`,
      ].join("");
    case "grafis":
      return [
        `<rect x="72" y="72" width="368" height="368" rx="72" fill="${palette.background}"/>`,
        `<circle cx="256" cy="196" r="70" fill="${palette.accent}"/>`,
      ].join("");
    default:
      return "";
  }
}

function labelBaseline(style: LogoStyle): number {
  switch (style) {
    case "retro":
      return 282;
    case "geometris":
      return 396;
    case "grafis":
      return 356;
    default:
      return 282;
  }
}

function buildLabel(prompt: string): string {
  const words = prompt
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0)
    .slice(0, 3);
  if (words.length === 0) {
    return "LOGO";
  }
  const label = words.join(" ").toUpperCase();
  return label.length > 18 ? `${label.slice(0, 17)}…` : label;
}

function labelFontSize(label: string): number {
  if (label.length <= 10) {
    return 46;
  }
  if (label.length <= 16) {
    return 36;
  }
  return 28;
}

/** Ampersand, kept apart so the entity table stays readable. */
const AMP = String.fromCharCode(38);

const XML_ENTITIES: Readonly<Record<string, string>> = {
  "&": `${AMP}amp;`,
  "<": `${AMP}lt;`,
  ">": `${AMP}gt;`,
  '"': `${AMP}quot;`,
  "'": `${AMP}apos;`,
};

function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => {
    return XML_ENTITIES[character] ?? character;
  });
}
