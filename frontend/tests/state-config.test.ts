import { describe, expect, it } from "vitest";
import {
  DEFAULT_CONFIG,
  DESIGN_SCALE_RANGE,
  DESIGN_XY_RANGE,
  MAX_QUANTITY,
  createConfig,
  createDraft,
  designIdForZone,
  isConfig,
  isDraft,
  normalizeCart,
  normalizeConfig,
  normalizeDesignPlacement,
  normalizeDesigns,
  normalizeDraft,
  normalizeQuantity,
} from "../src/state/config";

describe("config factory", () => {
  it("starts from the default config", () => {
    expect(createConfig()).toEqual(DEFAULT_CONFIG);
  });

  it("keeps valid overrides", () => {
    const config = createConfig({
      productId: "hoodie",
      sizeId: "XL",
      colorId: "terakota",
      fabricId: "fleece",
      quantity: 3,
    });
    expect(config.productId).toBe("hoodie");
    expect(config.sizeId).toBe("XL");
    expect(config.colorId).toBe("terakota");
    expect(config.fabricId).toBe("fleece");
    expect(config.quantity).toBe(3);
  });

  it("falls back to the defaults for invalid overrides", () => {
    const config = createConfig({
      productId: "bathrobe" as never,
      sizeId: "XXXL" as never,
      colorId: "#000000" as never,
      fabricId: "silk" as never,
      quantity: 0,
    });
    expect(config.productId).toBe(DEFAULT_CONFIG.productId);
    expect(config.sizeId).toBe(DEFAULT_CONFIG.sizeId);
    expect(config.colorId).toBe(DEFAULT_CONFIG.colorId);
    expect(config.fabricId).toBe(DEFAULT_CONFIG.fabricId);
    expect(config.quantity).toBe(1);
  });

  it("never carries a cart item id", () => {
    const config = createConfig();
    expect(Object.keys(config)).not.toContain("id");
    expect("editingId" in config).toBe(false);
  });
});

describe("config normalizer", () => {
  it("repairs a damaged config", () => {
    const config = normalizeConfig({
      productId: "polo",
      sizeId: "L",
      colorId: "arang",
      fabricId: "polyester",
      quantity: "many",
      designs: {
        front: {
          id: "design-front",
          name: "Logo",
          image: "/logo.png",
          source: "upload",
          inkId: "plastisol",
          x: 0.5,
          y: -0.25,
          scale: 1.2,
          rotation: 30,
        },
      },
    });
    expect(config.quantity).toBe(1);
    expect(config.designs.front?.inkId).toBe("plastisol");
    expect(isConfig(config)).toBe(true);
  });

  it("drops designs of unknown zones", () => {
    const designs = normalizeDesigns({
      front: {
        id: "design-front",
        name: "Logo",
        image: "/logo.png",
        source: "upload",
        inkId: "dtf",
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
      },
      shoulder: {
        id: "design-shoulder",
        name: "Logo",
        image: "/logo.png",
        source: "upload",
        inkId: "dtf",
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
      },
    });
    expect(Object.keys(designs)).toEqual(["front"]);
  });

  it("keeps product-only zones out of other models", () => {
    const hood = {
      id: "design-hood",
      name: "Logo",
      image: "/logo.png",
      source: "upload",
      inkId: "dtf",
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
    };
    expect(normalizeDesigns({ hood }, "tshirt")).toEqual({});
    const hoodieDesigns = normalizeDesigns({ hood }, "hoodie");
    expect(Object.keys(hoodieDesigns)).toEqual(["hood"]);
    expect(
      isConfig({
        ...createConfig({ productId: "hoodie" }),
        designs: hoodieDesigns,
      }),
    ).toBe(true);
    expect(
      isConfig({
        ...createConfig({ productId: "tshirt" }),
        designs: hoodieDesigns,
      }),
    ).toBe(false);
  });

  it("applies the loose storage guards", () => {
    const design = normalizeDesignPlacement("front", {
      id: "",
      name: "",
      image: 42,
      source: "hologram",
      inkId: "sparkle",
      x: 99,
      y: -99,
      scale: 99,
      rotation: 900,
    });
    expect(design?.id).toBe(designIdForZone("front"));
    expect(design?.name).toBe("Desain");
    expect(design?.image).toBe("");
    expect(design?.source).toBe("sample");
    expect(design?.inkId).toBe("dtf");
    expect(design?.x).toBe(DESIGN_XY_RANGE.max);
    expect(design?.y).toBe(DESIGN_XY_RANGE.min);
    expect(design?.scale).toBe(DESIGN_SCALE_RANGE.max);
    expect(design?.rotation).toBe(180);
  });

  it("clamps the quantity", () => {
    expect(normalizeQuantity(0)).toBe(1);
    expect(normalizeQuantity(-5)).toBe(1);
    expect(normalizeQuantity(2.7)).toBe(2);
    expect(normalizeQuantity(1000)).toBe(MAX_QUANTITY);
    expect(normalizeQuantity("4")).toBe(1);
  });

  it("survives values that are not objects", () => {
    expect(normalizeConfig(null)).toEqual(DEFAULT_CONFIG);
    expect(normalizeConfig("nonsense")).toEqual(DEFAULT_CONFIG);
    expect(normalizeConfig([])).toEqual(DEFAULT_CONFIG);
    expect(normalizeDraft(7).config).toEqual(DEFAULT_CONFIG);
  });
});

describe("draft normalizer", () => {
  it("keeps the editing id outside the config", () => {
    const draft = normalizeDraft({
      version: 2,
      config: createConfig({ productId: "jersey" }),
      editingId: "item-7",
    });
    expect(isDraft(draft)).toBe(true);
    expect(draft.editingId).toBe("item-7");
    expect("editingId" in draft.config).toBe(false);
  });

  it("drops an invalid editing id", () => {
    const draft = normalizeDraft({
      version: 2,
      config: createConfig(),
      editingId: 42,
    });
    expect(draft.editingId).toBeNull();
  });

  it("creates an empty draft", () => {
    const draft = createDraft();
    expect(draft.version).toBe(2);
    expect(draft.editingId).toBeNull();
    expect(draft.config).toEqual(DEFAULT_CONFIG);
  });
});

describe("cart normalizer", () => {
  it("drops items without an id and items that repeat an id", () => {
    const cart = normalizeCart([
      {
        id: "a",
        version: 2,
        config: createConfig(),
        thumbnail: null,
      },
      {
        id: "a",
        version: 2,
        config: createConfig({ productId: "polo" }),
        thumbnail: null,
      },
      {
        version: 2,
        config: createConfig(),
        thumbnail: null,
      },
      "not an object",
    ]);
    expect(cart).toHaveLength(1);
    expect(cart[0]?.id).toBe("a");
    expect(cart[0]?.config.productId).toBe("tshirt");
  });

  it("returns an empty cart for a broken payload", () => {
    expect(normalizeCart(null)).toEqual([]);
    expect(normalizeCart({})).toEqual([]);
  });
});
