import { Object3D } from "three";
import { describe, expect, it } from "vitest";
import {
  hideMockupExcludedObjects,
  MOCKUP_EXCLUDED_OBJECT_FLAG,
  mockupCapturePixelRatio,
} from "../src/scene/mockup-capture";

describe("mockup capture quality", () => {
  it("increases the pixel ratio for a detailed output", () => {
    expect(mockupCapturePixelRatio(1, 640, 640)).toBe(2.5);
  });

  it("never reduces the renderer's current pixel ratio", () => {
    expect(mockupCapturePixelRatio(2, 1_600, 1_600)).toBe(2);
  });

  it("caps the temporary pixel ratio on small canvases", () => {
    expect(mockupCapturePixelRatio(1, 200, 200)).toBe(4);
  });
});

describe("mockup exclusions", () => {
  it("hides excluded objects and restores their visibility", () => {
    const root = new Object3D();
    const wardrobe = new Object3D();
    wardrobe.userData[MOCKUP_EXCLUDED_OBJECT_FLAG] = true;
    root.add(wardrobe);

    const restore = hideMockupExcludedObjects(root);
    expect(wardrobe.visible).toBe(false);
    restore();
    expect(wardrobe.visible).toBe(true);
  });
});
