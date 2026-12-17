import { describe, expect, it } from "vitest";
import { WARDROBE_PATHS } from "../src/scene/environment-assets";
import { SCENE_FLOOR_Y } from "../src/scene/scene-layout";
import {
  WARDROBE_HANGER_X,
  WARDROBE_HANGER_Y,
  WARDROBE_POSITION,
  WARDROBE_SHELF_Y,
} from "../src/scene/wardrobe-layout";

describe("wardrobe layout", () => {
  it("keeps the asset hanger row evenly spaced and centered", () => {
    expect(WARDROBE_HANGER_X).toHaveLength(5);
    expect(WARDROBE_HANGER_X.reduce<number>((sum, x) => sum + x, 0)).toBeCloseTo(0, 10);

    const gaps = WARDROBE_HANGER_X.slice(1).map(
      (x, index) => x - WARDROBE_HANGER_X[index]!,
    );
    for (const gap of gaps) {
      expect(gap).toBeCloseTo(0.4, 10);
    }
  });

  it("matches the delivered wardrobe manifest", () => {
    expect(WARDROBE_POSITION).toEqual([0, SCENE_FLOOR_Y, -1.02]);
    expect(WARDROBE_SHELF_Y).toEqual([0.12, 2.04]);
    expect(WARDROBE_HANGER_Y).toBe(1.72);
    expect(WARDROBE_PATHS).toEqual({
      rack: "/wardrobe/rack.glb",
      shelf: "/wardrobe/shelf.glb",
      hanger: "/wardrobe/hanger.glb",
    });
  });
});
