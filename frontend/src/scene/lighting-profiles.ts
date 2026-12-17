/** The two studio setups: daylight catalogue view and dark glow preview. */
export type SceneMode = "day" | "night";

export interface LightingProfile {
  /** Strength of the image-based studio environment. */
  readonly environmentIntensity: number;
  readonly ambientIntensity: number;
  readonly ambientColor: string;
  readonly keyIntensity: number;
  readonly keyColor: string;
  readonly keyPosition: [number, number, number];
  readonly fillIntensity: number;
  readonly fillColor: string;
  readonly fillPosition: [number, number, number];
  readonly rimIntensity: number;
  readonly rimColor: string;
  readonly rimPosition: [number, number, number];
  /** Opacity of the shadow-catching ground plane. */
  readonly groundOpacity: number;
}

/**
 * Day is a bright, warm studio. Night drops the exposure, cools the light and
 * raises the environment contribution so glossy inks read as reflections
 * instead of flat colour. The material response changes with the lighting.
 */
export const LIGHTING_PROFILES: Readonly<Record<SceneMode, LightingProfile>> = {
  day: {
    environmentIntensity: 0.55,
    ambientIntensity: 0.9,
    ambientColor: "#fff4e6",
    keyIntensity: 2.4,
    keyColor: "#fff5df",
    keyPosition: [2, 4, 3],
    fillIntensity: 1.1,
    fillColor: "#eef3ff",
    fillPosition: [-2, 1, -2],
    rimIntensity: 0.5,
    rimColor: "#ffffff",
    rimPosition: [0, 2, -3],
    groundOpacity: 0.13,
  },
  night: {
    environmentIntensity: 0.18,
    ambientIntensity: 0.18,
    ambientColor: "#7f8fc4",
    keyIntensity: 0.55,
    keyColor: "#9fb4ff",
    keyPosition: [2, 3.5, 2.5],
    fillIntensity: 0.3,
    fillColor: "#6d5fd0",
    fillPosition: [-2, 0.5, -2],
    rimIntensity: 0.9,
    rimColor: "#b9c6ff",
    rimPosition: [0, 1.5, -3],
    groundOpacity: 0.24,
  },
};

export function lightingProfile(mode: SceneMode): LightingProfile {
  return LIGHTING_PROFILES[mode];
}

/** Night mode is the only mode where glow-in-the-dark ink may light up. */
export function isGlowMode(mode: SceneMode): boolean {
  return mode === "night";
}
