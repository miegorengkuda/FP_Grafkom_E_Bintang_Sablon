import { describe, expect, it } from "vitest";
import { PRODUCT_IDS, type ProductId } from "../src/data/products";
import { SIZE_IDS } from "../src/data/sizes";
import { mannequinFitFor } from "../src/scene/mannequin-fit";

const PRODUCT: ProductId = "tshirt";

describe("mannequin fit", () => {
  it("keeps the medium product as the unit scale", () => {
    for (const productId of PRODUCT_IDS) {
      const fit = mannequinFitFor(productId, "M");
      expect(fit.width).toBe(1);
      expect(fit.height).toBe(1);
      expect(fit.depth).toBe(1);
      expect(fit.chestDeltaCm).toBe(0);
    }
  });

  it("scales torso width monotonically across the size chart", () => {
    const widths = SIZE_IDS.map((size) => mannequinFitFor(PRODUCT, size).width);
    for (let index = 1; index < widths.length; index += 1) {
      expect(widths[index]).toBeGreaterThan(widths[index - 1]!);
    }
    expect(widths[0]).toBeLessThan(1);
    expect(widths.at(-1)).toBeGreaterThan(1);
  });

  it("deepens and stretches less than it widens", () => {
    const fit = mannequinFitFor(PRODUCT, "XXL");
    expect(fit.depth).toBeLessThan(fit.width);
    expect(fit.height).toBeLessThan(fit.depth);
    expect(fit.chestDeltaCm).toBeGreaterThan(0);
  });

  it("flags large sizes for manual clipping review", () => {
    expect(mannequinFitFor(PRODUCT, "S").clippingRisk).toBe("low");
    expect(mannequinFitFor(PRODUCT, "XXL").clippingRisk).toBe("watch");
  });
});
