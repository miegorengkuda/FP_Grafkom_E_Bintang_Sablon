import { describe, expect, it } from "vitest";
import {
  DEFAULT_SCENE_SETTINGS,
  isEnvironmentSource,
  patchSceneSettings,
} from "../src/scene/scene-settings";

describe("scene settings", () => {
  it("keeps every debug surface enabled by default", () => {
    expect(DEFAULT_SCENE_SETTINGS).toEqual({
      mannequin: true,
      wardrobe: true,
      lighting: true,
      clippingGuard: false,
      environment: "auto",
    });
  });

  it("patches only the requested fields", () => {
    const next = patchSceneSettings(DEFAULT_SCENE_SETTINGS, {
      wardrobe: false,
      environment: "procedural",
    });
    expect(next).toEqual({
      ...DEFAULT_SCENE_SETTINGS,
      wardrobe: false,
      environment: "procedural",
    });
  });

  it("guards environment source values", () => {
    expect(isEnvironmentSource("auto")).toBe(true);
    expect(isEnvironmentSource("hdri")).toBe(true);
    expect(isEnvironmentSource("procedural")).toBe(true);
    expect(isEnvironmentSource("studio")).toBe(false);
    expect(isEnvironmentSource(1)).toBe(false);
  });
});
