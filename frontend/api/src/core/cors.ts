/** Origin used while the frontend still runs on the local dev server. */
export const DEFAULT_ALLOWED_ORIGINS = "http://localhost:5173";

/** Splits the comma separated allowlist from the Worker configuration. */
export function parseAllowedOrigins(raw: string | undefined): readonly string[] {
  if (raw === undefined) {
    return [DEFAULT_ALLOWED_ORIGINS];
  }
  const origins = raw
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
  return origins.length > 0 ? origins : [DEFAULT_ALLOWED_ORIGINS];
}

/**
 * True when a request may use the endpoint. A request without an Origin
 * header comes from a script or a command line tool, never from a browser
 * page, so it is allowed.
 */
export function isOriginAllowed(
  origin: string | null,
  allowed: readonly string[],
): boolean {
  if (origin === null) {
    return true;
  }
  if (allowed.includes("*")) {
    return true;
  }
  return allowed.includes(origin);
}

/** CORS headers for a response. The origin is echoed only when allowed. */
export function corsHeaders(
  origin: string | null,
  allowed: readonly string[],
): Record<string, string> {
  const headers: Record<string, string> = {
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    vary: "Origin",
  };
  if (origin !== null && isOriginAllowed(origin, allowed)) {
    headers["access-control-allow-origin"] = origin;
  }
  return headers;
}
