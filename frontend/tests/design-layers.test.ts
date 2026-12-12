import { describe, expect, it } from "vitest";
import { createConfig, normalizeCart, normalizeConfig } from "../src/state/config";
import {
  addZoneLayer,
  clearZoneLayers,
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
});
