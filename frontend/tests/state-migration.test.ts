import { describe, expect, it } from "vitest";
import {
  DRAFT_SCHEMA_VERSION,
  designIdForZone,
  isCart,
  isConfig,
  isDraft,
} from "../src/state/config";
import {
  migrateLegacyCartV1,
  migrateLegacyConfigV1,
  migrateLegacyDesignV1,
  migrateLegacyDraftV1,
} from "../src/state/migrate";
import {
  EXPECTED_CART_V2,
  EXPECTED_DRAFT_V2,
  LEGACY_CART_V1,
  LEGACY_DRAFT_V1,
} from "./fixtures/legacy-v1";

describe("v1 config migration", () => {
  it("maps the legacy labels to the version 2 ids", () => {
    const config = migrateLegacyConfigV1(LEGACY_DRAFT_V1);
    expect(config).not.toBeNull();
    expect(config?.productId).toBe("crew-neck");
    expect(config?.sizeId).toBe("L");
    expect(config?.colorId).toBe("biru-tinta");
    expect(config?.fabricId).toBe("fleece");
    expect(config?.quantity).toBe(2);
  });

  it("maps the legacy ink and source labels", () => {
    const config = migrateLegacyConfigV1(LEGACY_DRAFT_V1);
    expect(config?.designs.front?.inkId).toBe("glow");
    expect(config?.designs.front?.source).toBe("upload");
    expect(config?.designs.back?.inkId).toBe("dtf");
    expect(config?.designs.back?.source).toBe("sample");
  });

  it("gives every design a deterministic id", () => {
    const config = migrateLegacyConfigV1(LEGACY_DRAFT_V1);
    expect(config?.designs.front?.id).toBe(designIdForZone("front"));
    expect(config?.designs.back?.id).toBe(designIdForZone("back"));
  });

  it("matches the expected version 2 config", () => {
    expect(migrateLegacyConfigV1(LEGACY_DRAFT_V1)).toEqual(
      EXPECTED_DRAFT_V2.config,
    );
  });

  it("falls back to the defaults for unknown values", () => {
    const config = migrateLegacyConfigV1({
      product: "bathrobe",
      size: "XXXL",
      color: "#123456",
      fabric: "Silk",
      quantity: -3,
      designs: { shoulder: { ink: "Sparkle" } },
    });
    expect(config?.productId).toBe("tshirt");
    expect(config?.sizeId).toBe("M");
    expect(config?.colorId).toBe("biru-tinta");
    expect(config?.fabricId).toBe("cotton-combed");
    expect(config?.quantity).toBe(1);
    expect(config?.designs).toEqual({});
  });

  it("rejects a payload that is not an object", () => {
    expect(migrateLegacyConfigV1(null)).toBeNull();
    expect(migrateLegacyConfigV1("nonsense")).toBeNull();
    expect(migrateLegacyDesignV1("front", 42)).toBeNull();
  });
});

describe("v1 draft migration", () => {
  it("matches the expected version 2 draft", () => {
    const draft = migrateLegacyDraftV1(LEGACY_DRAFT_V1);
    expect(draft).toEqual(EXPECTED_DRAFT_V2);
    expect(isDraft(draft)).toBe(true);
  });

  it("moves the editing id out of the payload", () => {
    const draft = migrateLegacyDraftV1(LEGACY_DRAFT_V1);
    expect(draft?.editingId).toBe("legacy-item-1");
    expect("id" in (draft?.config ?? {})).toBe(false);
  });

  it("drops the thumbnail the legacy app leaked into the draft", () => {
    const draft = migrateLegacyDraftV1(LEGACY_DRAFT_V1);
    expect(LEGACY_DRAFT_V1.thumb).toBeDefined();
    expect(JSON.stringify(draft)).not.toContain("thumb");
    expect(isConfig(draft?.config)).toBe(true);
  });

  it("reports the schema version", () => {
    expect(migrateLegacyDraftV1(LEGACY_DRAFT_V1)?.version).toBe(
      DRAFT_SCHEMA_VERSION,
    );
  });
});

describe("v1 cart migration", () => {
  it("matches the expected version 2 cart", () => {
    const cart = migrateLegacyCartV1(LEGACY_CART_V1);
    expect(cart).toEqual(EXPECTED_CART_V2);
    expect(isCart(cart)).toBe(true);
  });

  it("keeps the thumbnail of every cart item", () => {
    const cart = migrateLegacyCartV1(LEGACY_CART_V1);
    expect(cart[0]?.thumbnail).toBe(LEGACY_CART_V1[0]?.thumb);
    expect(cart[1]?.thumbnail).toBeNull();
  });

  it("drops items that repeat an id", () => {
    const cart = migrateLegacyCartV1([
      ...LEGACY_CART_V1,
      {
        id: "legacy-item-1",
        product: "tshirt",
        size: "M",
        color: "#344b75",
        fabric: "Cotton Combed",
        quantity: 9,
        designs: {},
      },
    ]);
    expect(cart).toHaveLength(2);
  });

  it("returns an empty cart for a broken payload", () => {
    expect(migrateLegacyCartV1(null)).toEqual([]);
    expect(migrateLegacyCartV1({})).toEqual([]);
    expect(migrateLegacyCartV1(["nonsense"])).toEqual([]);
  });
});
