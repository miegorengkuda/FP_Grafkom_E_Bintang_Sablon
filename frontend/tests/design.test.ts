import { describe, expect, it } from "vitest";
import {
  hasGlowInk,
  patchDesign,
  placeDesign,
  printedZones,
  removeDesign,
  renderableDesigns,
} from "../src/state/design";
import {
  DESIGN_ROTATION_RANGE,
  DESIGN_SCALE_FLOOR,
  createConfig,
} from "../src/state/config";

const INPUT = {
  image: "/designs/Surya.png",
  name: "Surya",
  source: "sample" as const,
};

describe("placing a design", () => {
  it("adds a design with default placement", () => {
    const config = placeDesign(createConfig(), "front", INPUT);
    const design = config.designs.front;
    expect(design?.id).toBe("design-front");
    expect(design?.name).toBe("Surya");
    expect(design?.inkId).toBe("dtf");
    expect(design?.x).toBe(0);
    expect(design?.scale).toBe(1);
  });

  it("keeps the placement when the artwork is replaced", () => {
    const placed = placeDesign(createConfig(), "front", INPUT);
    const moved = patchDesign(placed, "front", {
      x: 0.4,
      scale: 1.2,
      inkId: "glow",
    });
    const replaced = placeDesign(moved, "front", {
      ...INPUT,
      name: "Orbit",
      image: "/designs/Orbit.png",
    });
    const design = replaced.designs.front;
    expect(design?.name).toBe("Orbit");
    expect(design?.image).toBe("/designs/Orbit.png");
    expect(design?.x).toBe(0.4);
    expect(design?.scale).toBe(1.2);
    expect(design?.inkId).toBe("glow");
  });

  it("places the hood only on the hoodie", () => {
    const shirt = createConfig({ productId: "tshirt" });
    expect(placeDesign(shirt, "hood", INPUT)).toBe(shirt);

    const hoodie = createConfig({ productId: "hoodie" });
    const placed = placeDesign(hoodie, "hood", INPUT);
    expect(placed.designs.hood?.name).toBe("Surya");
    expect(printedZones(placed)).toEqual(["hood"]);
  });

  it("applies placement overrides", () => {
    const config = placeDesign(createConfig(), "back", INPUT, {
      x: -0.5,
      y: 0.25,
      scale: 1.4,
      rotation: 45,
    });
    const design = config.designs.back;
    expect(design?.x).toBe(-0.5);
    expect(design?.y).toBe(0.25);
    expect(design?.scale).toBe(1.4);
    expect(design?.rotation).toBe(45);
  });
});

describe("patching a design", () => {
  it("keeps live position and scale unbounded, but clamps rotation", () => {
    const placed = placeDesign(createConfig(), "front", INPUT);
    const patched = patchDesign(placed, "front", {
      x: 99,
      y: -99,
      scale: 99,
      rotation: 999,
    });
    const design = patched.designs.front;
    expect(design?.x).toBe(99);
    expect(design?.y).toBe(-99);
    expect(design?.scale).toBe(99);
    expect(design?.rotation).toBe(DESIGN_ROTATION_RANGE.max);
  });

  it("never lets the live scale collapse below the floor", () => {
    const placed = placeDesign(createConfig(), "front", INPUT);
    const patched = patchDesign(placed, "front", { scale: 0 });
    expect(patched.designs.front?.scale).toBe(DESIGN_SCALE_FLOOR);
  });

  it("ignores a zone without a design", () => {
    const config = createConfig();
    expect(patchDesign(config, "left", { scale: 1.2 })).toBe(config);
  });
});

describe("removing a design", () => {
  it("drops only the requested zone", () => {
    const placed = placeDesign(
      placeDesign(createConfig(), "front", INPUT),
      "back",
      INPUT,
    );
    const removed = removeDesign(placed, "front");
    expect(removed.designs.front).toBeUndefined();
    expect(removed.designs.back).toBeDefined();
  });

  it("returns the same config when the zone is empty", () => {
    const config = createConfig();
    expect(removeDesign(config, "front")).toBe(config);
  });
});

describe("design queries", () => {
  it("lists printed zones in contract order", () => {
    const config = placeDesign(
      placeDesign(createConfig(), "back", INPUT),
      "front",
      INPUT,
    );
    expect(printedZones(config)).toEqual(["front", "back"]);
  });

  it("detects glow ink", () => {
    const plain = placeDesign(createConfig(), "front", INPUT);
    expect(hasGlowInk(plain)).toBe(false);

    const glow = patchDesign(plain, "front", { inkId: "glow" });
    expect(hasGlowInk(glow)).toBe(true);
  });

  it("filters designs whose artwork was stripped", () => {
    const placed = placeDesign(createConfig(), "front", INPUT);
    const stripped = patchDesign(placed, "front", { image: "" });
    expect(renderableDesigns(stripped)).toEqual({});
  });
});
