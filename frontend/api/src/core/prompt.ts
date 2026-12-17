import type { LogoStyle } from "../../../src/ai/types";

/** Edge length of the generated artwork, in pixels. */
export const LOGO_IMAGE_SIZE = 512;

/**
 * Style directives appended to the prompt. They keep the model on a flat
 * screen print look so the background remover has an easy subject to isolate.
 */
const STYLE_DIRECTIVES: Record<LogoStyle, string> = {
  grafis:
    "flat vector logo, bold simple shapes, two color palette, screen print friendly",
  retro:
    "vintage retro badge logo, muted warm palette, screen print friendly",
  geometris:
    "geometric abstract logo, clean symmetry, limited palette, screen print friendly",
};

const CLOSING_DIRECTIVE =
  "centered composition, plain solid white background, print ready";

/** Builds the final prompt sent to the model. */
export function buildPrompt(prompt: string, style: LogoStyle): string {
  return `${prompt}. ${STYLE_DIRECTIVES[style]}. ${CLOSING_DIRECTIVE}`;
}
