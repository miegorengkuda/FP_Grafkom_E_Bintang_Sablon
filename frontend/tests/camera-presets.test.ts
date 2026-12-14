import { describe, expect, it } from "vitest";
import {
  cameraDistance,
  cameraPositionForView,
  cameraTargetY,
} from "../src/scene/camera-presets";

describe("camera angle presets", () => {
  it("places the front and back cameras on the z axis", () => {
    const front = cameraPositionForView("front", "tshirt", 1);
    const back = cameraPositionForView("back", "tshirt", 1);
    expect(front.x).toBe(0);
    expect(front.z).toBeGreaterThan(0);
    expect(back.x).toBe(0);
    expect(back.z).toBeLessThan(0);
  });

  it("places the left and right cameras on opposite sides", () => {
    const left = cameraPositionForView("left", "hoodie", 1);
    const right = cameraPositionForView("right", "hoodie", 1);
    expect(left.x).toBeLessThan(0);
    expect(left.z).toBe(0);
    expect(right.x).toBeGreaterThan(0);
    expect(right.z).toBe(0);
    expect(Math.abs(left.x)).toBe(cameraDistance("hoodie", 1));
    expect(Math.abs(right.x)).toBe(cameraDistance("hoodie", 1));
    expect(left.y).toBe(cameraTargetY("hoodie") + 0.03);
    expect(right.y).toBe(cameraTargetY("hoodie") + 0.03);
  });
});
