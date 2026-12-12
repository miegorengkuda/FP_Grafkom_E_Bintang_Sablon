import { describe, expect, it } from "vitest";
import { createConfig, normalizeCart, normalizeConfig } from "../src/state/config";
import {
  addZoneLayer,
  clearZoneLayers,
  hasGlowInk,
  layerInkId,
  removeZoneLayer,
  reorderZoneLayer,
  updateZoneLayer,
  zoneLayers,
} from "../src/state/design";
import { printSurcharge } from "../src/state/pricing";

function layer(
  id: string,
  url: string,
  x = 0,
  y = 0,
): {
  readonly id: string;
  readonly url: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly rotation: number;
} {
  return { id, url, name: id, x, y, scale: 1, rotation: 0 };
}

describe("zone layers", () => {
  it("appends layers and offsets a new decal over an existing one", () => {
    let config = addZoneLayer(createConfig(), "front", layer("back", "/a.png"));
    config = addZoneLayer(config, "front", {
      id: "front",
      url: "/b.png",
      name: "Front",
    });

    const layers = zoneLayers(config.designs.front);
    expect(layers.map((entry) => entry.id)).toEqual(["back", "front"]);
    expect(layers[1]?.x).toBeCloseTo(0.08);
    expect(layers[1]?.y).toBeCloseTo(0.08);
  });

  it("updates, reorders and removes only the requested layer", () => {
    let config = addZoneLayer(createConfig(), "front", layer("a", "/a.png"));
    config = addZoneLayer(config, "front", layer("b", "/b.png"));
    config = addZoneLayer(config, "front", layer("c", "/c.png"));

    config = updateZoneLayer(config, "front", "b", { x: 0.5, scale: 1.5 });
    expect(zoneLayers(config.designs.front)[0]?.x).toBe(0);
    expect(zoneLayers(config.designs.front)[1]?.x).toBe(0.5);
    expect(zoneLayers(config.designs.front)[1]?.scale).toBe(1.5);

    config = reorderZoneLayer(config, "front", "b", "forward");
    expect(zoneLayers(config.designs.front).map((entry) => entry.id)).toEqual([
      "a",
      "c",
      "b",
    ]);

    config = removeZoneLayer(config, "front", "c");
    expect(zoneLayers(config.designs.front).map((entry) => entry.id)).toEqual([
      "a",
      "b",
    ]);
  });

  it("clears every layer in one zone", () => {
    let config = addZoneLayer(createConfig(), "front", layer("a", "/a.png"));
    config = addZoneLayer(config, "back", layer("b", "/b.png"));
    config = clearZoneLayers(config, "front");

    expect(config.designs.front).toBeUndefined();
    expect(config.designs.back).toBeDefined();
  });

  it("accepts the layer-array zone shape directly", () => {
    const config = createConfig({
      designs: {
        front: {
          layers: [layer("a", "/a.png")],
          inkId: "dtf",
        },
      },
    });

    expect(zoneLayers(config.designs.front)).toEqual([
      layer("a", "/a.png"),
    ]);
  });

  it("migrates a legacy single-artwork zone into one layer", () => {
    const config = normalizeConfig({
      designs: {
        front: {
          id: "design-front",
          name: "Legacy",
          image: "/legacy.png",
          source: "upload",
          inkId: "dtf",
          x: 0.2,
          y: -0.1,
          scale: 1.2,
          rotation: 15,
        },
      },
    });

    expect(zoneLayers(config.designs.front)).toEqual([
      {
        id: "design-front",
        url: "/legacy.png",
        name: "Legacy",
        x: 0.2,
        y: -0.1,
        scale: 1.2,
        rotation: 15,
      },
    ]);
  });

  it("keeps legacy cart items readable", () => {
    const cart = normalizeCart([
      {
        id: "legacy",
        version: 2,
        config: {
          ...createConfig(),
          designs: {
            front: {
              id: "design-front",
              name: "Legacy",
              image: "/legacy.png",
              source: "upload",
              inkId: "dtf",
              x: 0,
              y: 0,
              scale: 1,
              rotation: 0,
            },
          },
        },
        thumbnail: null,
      },
    ]);

    expect(zoneLayers(cart[0]?.config.designs.front)[0]?.url).toBe(
      "/legacy.png",
    );
  });

  it("charges a printed zone once regardless of layer count", () => {
    let config = addZoneLayer(createConfig(), "front", layer("a", "/a.png"));
    config = addZoneLayer(config, "front", layer("b", "/b.png"));

    expect(printSurcharge(config)).toBe(15000);
  });

  it("supports multiple decals with different ink types in the same UV zone", () => {
    let config = addZoneLayer(createConfig(), "front", {
      ...layer("a", "/a.png"),
      inkId: "glow",
    });
    config = addZoneLayer(config, "front", {
      ...layer("b", "/b.png"),
      inkId: "plastisol",
    });

    const layers = zoneLayers(config.designs.front);
    expect(layers).toHaveLength(2);
    expect(layerInkId(layers[0]!, config.designs.front)).toBe("glow");
    expect(layerInkId(layers[1]!, config.designs.front)).toBe("plastisol");
    expect(hasGlowInk(config)).toBe(true);
    // Glow (30.000) + Plastisol (20.000)
    expect(printSurcharge(config)).toBe(50000);

    // Updating one layer's ink leaves the sibling layer's ink unchanged
    config = updateZoneLayer(config, "front", "a", { inkId: "rubber" });
    const updated = zoneLayers(config.designs.front);
    expect(layerInkId(updated[0]!, config.designs.front)).toBe("rubber");
    expect(layerInkId(updated[1]!, config.designs.front)).toBe("plastisol");
    expect(hasGlowInk(config)).toBe(false);
    expect(printSurcharge(config)).toBe(18000 + 20000);

    // Reordering keeps each layer's own ink intact
    config = reorderZoneLayer(config, "front", "a", "forward");
    const reordered = zoneLayers(config.designs.front);
    expect(reordered.map((entry) => entry.id)).toEqual(["b", "a"]);
    expect(layerInkId(reordered[0]!, config.designs.front)).toBe("plastisol");
    expect(layerInkId(reordered[1]!, config.designs.front)).toBe("rubber");
  });
});
