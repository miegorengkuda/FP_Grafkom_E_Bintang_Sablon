import type { EnvironmentSource } from "./environment-assets";

export interface SceneSettings {
  readonly mannequin: boolean;
  readonly wardrobe: boolean;
  readonly lighting: boolean;
  /** Overlays a conservative bust shell to inspect clipping risk. */
  readonly clippingGuard: boolean;
  readonly environment: EnvironmentSource;
}

export const DEFAULT_SCENE_SETTINGS: SceneSettings = {
  mannequin: true,
  wardrobe: true,
  lighting: true,
  clippingGuard: false,
  environment: "auto",
};

export function patchSceneSettings(
  current: SceneSettings,
  patch: Partial<SceneSettings>,
): SceneSettings {
  return {
    ...current,
    ...patch,
  };
}

export function isEnvironmentSource(value: unknown): value is EnvironmentSource {
  return value === "auto" || value === "procedural" || value === "hdri";
}
