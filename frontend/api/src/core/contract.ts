import {
  LOGO_MAX_PROMPT_LENGTH,
  isLogoStyle,
  type LogoStyle,
} from "../../../src/ai/types";

/** Style used when the request does not name one. */
export const DEFAULT_STYLE: LogoStyle = "grafis";

export interface ParsedLogoRequest {
  readonly prompt: string;
  readonly style: LogoStyle;
}

export type ParsedLogoRequestResult =
  | { readonly ok: true; readonly value: ParsedLogoRequest }
  | { readonly ok: false; readonly message: string };

/**
 * Validates the body of a logo request. Unknown fields are ignored, every
 * field is checked before it reaches the model.
 */
export function parseLogoRequest(raw: unknown): ParsedLogoRequestResult {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, message: "Body harus berupa objek JSON." };
  }

  const record = raw as Record<string, unknown>;
  const prompt = typeof record.prompt === "string" ? record.prompt.trim() : "";
  if (prompt.length < 1) {
    return { ok: false, message: "Prompt wajib diisi." };
  }
  if (prompt.length > LOGO_MAX_PROMPT_LENGTH) {
    return {
      ok: false,
      message: `Prompt maksimal ${LOGO_MAX_PROMPT_LENGTH} karakter.`,
    };
  }

  const style = record.style === undefined ? DEFAULT_STYLE : record.style;
  if (!isLogoStyle(style)) {
    return { ok: false, message: "Gaya tidak dikenal." };
  }

  return { ok: true, value: { prompt, style } };
}
