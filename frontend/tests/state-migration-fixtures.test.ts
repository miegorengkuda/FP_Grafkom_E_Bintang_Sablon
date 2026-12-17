import { describe, expect, it } from "vitest";
import {
  DRAFT_SCHEMA_VERSION,
  CART_SCHEMA_VERSION,
  designIdForZone,
  isCart,
  isConfig,
  isDraft,
  resolveLegacyColorId,
  resolveLegacyDesignSource,
  resolveLegacyFabricId,
  resolveLegacyInkId,
  type LegacyConfigV1,
} from "../src/state/config";
import {
  EXPECTED_CART_V2,
  EXPECTED_DRAFT_V2,
  LEGACY_CART_V1,
  LEGACY_DRAFT_V1,
} from "./fixtures/legacy-v1";

const legacyDraft = LEGACY_DRAFT_V1;
const legacyCart = LEGACY_CART_V1;

describe("v1 to v2 migration fixtures", () => {
  it("keeps the legacy draft shape", () => {
    expect(legacyDraft.product).toBe("crew-neck");
    expect(legacyDraft.size).toBe("L");
    expect(legacyDraft.designs.front?.ink).toBe("Glow in the Dark");
  });

  it("keeps the legacy cart shape", () => {
    expect(legacyCart).toHaveLength(2);
    expect(legacyCart[0]?.id).toBe("legacy-item-1");
    expect(legacyCart[1]?.designs).toEqual({});
  });

  it("resolves every legacy label used by the fixtures", () => {
    const legacyItems: readonly LegacyConfigV1[] = [
      legacyDraft,
      ...legacyCart,
    ];
    for (const item of legacyItems) {
      expect(resolveLegacyFabricId(item.fabric)).not.toBeNull();
      expect(resolveLegacyColorId(item.color)).not.toBeNull();
      for (const design of Object.values(item.designs)) {
        expect(resolveLegacyInkId(design.ink)).not.toBeNull();
        expect(resolveLegacyDesignSource(design.source)).toBeTruthy();
      }
    }
  });

  it("describes a valid version 2 draft", () => {
    expect(EXPECTED_DRAFT_V2.version).toBe(DRAFT_SCHEMA_VERSION);
    expect(isDraft(EXPECTED_DRAFT_V2)).toBe(true);
    expect(isConfig(EXPECTED_DRAFT_V2.config)).toBe(true);
  });

  it("describes a valid version 2 cart", () => {
    expect(isCart(EXPECTED_CART_V2)).toBe(true);
    for (const item of EXPECTED_CART_V2) {
      expect(item.version).toBe(CART_SCHEMA_VERSION);
    }
  });

  it("moves the editing id out of the config", () => {
    expect(legacyDraft.id).toBe("legacy-item-1");
    expect(EXPECTED_DRAFT_V2.editingId).toBe("legacy-item-1");
    expect("id" in EXPECTED_DRAFT_V2.config).toBe(false);
  });

  it("drops the thumbnail from the draft but keeps it in the cart", () => {
    expect(legacyDraft.thumb).not.toBeUndefined();
    expect("thumb" in EXPECTED_DRAFT_V2.config).toBe(false);
    expect("thumbnail" in EXPECTED_DRAFT_V2).toBe(false);
    expect(EXPECTED_CART_V2[0]?.thumbnail).toBe(legacyDraft.thumb);
  });

  it("gives every migrated design a deterministic id", () => {
    const front = EXPECTED_DRAFT_V2.config.designs.front;
    const back = EXPECTED_DRAFT_V2.config.designs.back;
    expect(front?.id).toBe(designIdForZone("front"));
    expect(back?.id).toBe(designIdForZone("back"));
  });
});
