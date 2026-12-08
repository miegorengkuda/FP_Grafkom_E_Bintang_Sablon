/**
 * Shared contract between the browser client and the logo Worker.
 *
 * This module must stay free of DOM, React and Workers globals. The Worker
 * imports it directly, so everything declared here has to compile in a plain
 * ES2022 environment as well as in the browser.
 */

/** Visual direction of a generated logo. */
export const LOGO_STYLES = ["grafis", "retro", "geometris"] as const;

export type LogoStyle = (typeof LOGO_STYLES)[number];

/** Style used when the customer does not pick one. */
export const DEFAULT_LOGO_STYLE: LogoStyle = "grafis";

/** Longest prompt the endpoint accepts, counted after trimming. */
export const LOGO_MAX_PROMPT_LENGTH = 500;

/** Path of the logo endpoint on the Worker. */
export const LOGO_ENDPOINT_PATH = "/api/ai/logo";

/** How long the browser waits for the Worker before it gives up. */
export const LOGO_CLIENT_TIMEOUT_MS = 30_000;

/** Name of the provider reported to the browser. */
export const LOGO_PROVIDER_NAME = "cloudflare-flux-2-klein-4b";

export interface LogoRequest {
  /** Free text description, 1 to 500 characters. */
  readonly prompt: string;
  /** Optional style preset. */
  readonly style?: LogoStyle;
}

/** Every failure the endpoint or the client can report. */
export type LogoErrorCode =
  | "invalid_request"
  | "forbidden_origin"
  | "method_not_allowed"
  | "not_found"
  | "rate_limited"
  | "provider_error"
  | "not_configured"
  | "timeout"
  | "network_error"
  | "invalid_response"
  | "unknown";

export interface LogoSuccess {
  readonly ok: true;
  /** Artwork as a data URL, ready to be used as a decal. */
  readonly image: string;
  readonly provider: string;
  readonly model: string;
  /** Always false for a generated logo, true for the local demo logo. */
  readonly demo: boolean;
  /** True when the artwork carries an alpha channel. */
  readonly transparent: boolean;
  readonly width: number;
  readonly height: number;
}

export interface LogoFailure {
  readonly ok: false;
  readonly error: LogoErrorCode;
  readonly message: string;
}

export type LogoResponse = LogoSuccess | LogoFailure;

export function isLogoStyle(value: unknown): value is LogoStyle {
  return (
    typeof value === "string" &&
    (LOGO_STYLES as readonly string[]).includes(value)
  );
}

export function isLogoResponse(value: unknown): value is LogoResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  if (record.ok === true) {
    return typeof record.image === "string" && record.image.length > 0;
  }
  if (record.ok === false) {
    return (
      typeof record.error === "string" && typeof record.message === "string"
    );
  }
  return false;
}
