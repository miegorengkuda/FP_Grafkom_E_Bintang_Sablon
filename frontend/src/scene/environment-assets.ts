import type { SceneMode } from "./lighting-profiles";

/** Expected M5 delivery paths. Update only if the asset contract changes. */
export const HDRI_PATHS: Readonly<Record<SceneMode, string>> = {
  day: "/hdri/studio-day.hdr",
  night: "/hdri/studio-night.hdr",
};

export const MANNEQUIN_PATHS = {
  bust: "/mannequin/bust.glb",
  stand: "/mannequin/stand.glb",
} as const;

export const WARDROBE_PATHS = {
  rack: "/wardrobe/rack.glb",
  shelf: "/wardrobe/shelf.glb",
  hanger: "/wardrobe/hanger.glb",
} as const;

export type EnvironmentSource = "auto" | "procedural" | "hdri";
export type ResolvedEnvironmentSource = "procedural" | "hdri";

/** Public URL of the HDRI paired with a scene mode. */
export function hdriPath(mode: SceneMode): string {
  return HDRI_PATHS[mode];
}

/**
 * Resolve the source without loading an HDRI that is known to be missing.
 * An unavailable or unknown asset always falls back to procedural studio
 * lighting so the scene remains usable before M5 lands.
 */
export function resolveEnvironmentSource(
  requested: EnvironmentSource,
  hdriAvailable: boolean,
): ResolvedEnvironmentSource {
  if (requested !== "procedural" && hdriAvailable) {
    return "hdri";
  }
  return "procedural";
}

/**
 * True when a response starts with a Radiance HDR signature.
 *
 * A missing asset must never reach `RGBELoader`: dev servers and static hosts
 * often answer unknown paths with `200 text/html`, which would otherwise look
 * like a successful download and crash the canvas while parsing the HTML.
 */
export function isHdriMagic(header: string): boolean {
  return header.startsWith("#?RADIANCE") || header.startsWith("#?RGBE");
}
