import { describe, expect, it } from "vitest";
import { HANGER_X } from "../src/scene/wardrobe-layout";

describe("wardrobe layout", () => {
  it("keeps the temporary hanger row evenly spaced and centered", () => {
    expect(HANGER_X).toHaveLength(5);
    expect(HANGER_X.reduce<number>((sum, x) => sum + x, 0)).toBeCloseTo(0, 10);

    const gaps = HANGER_X.slice(1).map((x, index) => x - HANGER_X[index]!);
    for (const gap of gaps) {
      expect(gap).toBeCloseTo(0.36, 10);
    }
  });
});
