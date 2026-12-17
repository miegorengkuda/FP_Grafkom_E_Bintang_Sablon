import { describe, expect, it } from "vitest";
import { createConfig, type Config } from "../src/state/config";
import {
  DEFAULT_SHIPPING_METHOD,
  SHIPPING_METHODS,
  cartSubtotal,
  formatIDR,
  orderTotal,
  printSurcharge,
  shippingFee,
  unitPrice,
} from "../src/state/pricing";

function configWithDesigns(): Config {
  return createConfig({
    productId: "tshirt",
    sizeId: "M",
    fabricId: "cotton-combed",
    quantity: 1,
    designs: {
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
      back: {
        id: "design-back",
        name: "Logo",
        image: "/logo.png",
        source: "upload",
        inkId: "glow",
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
      },
    },
  });
}

describe("unit price", () => {
  it("adds the base price, the fabric and the size surcharge", () => {
    const price = unitPrice(
      createConfig({
        productId: "hoodie",
        sizeId: "XL",
        fabricId: "fleece",
      }),
    );
    expect(price).toBe(195000 + 18000 + 5000);
  });

  it("adds the surcharge of every printed zone", () => {
    const config = configWithDesigns();
    expect(printSurcharge(config)).toBe(15000 + 30000);
    expect(unitPrice(config)).toBe(85000 + 15000 + 30000);
  });

  it("charges the hoodie hood as its own print zone", () => {
    const config = createConfig({
      productId: "hoodie",
      designs: {
        hood: {
          id: "design-hood",
          name: "Logo",
          image: "/logo.png",
          source: "upload",
          inkId: "dtf",
          x: 0,
          y: 0,
          scale: 1,
          rotation: 0,
        },
      },
    });
    expect(printSurcharge(config)).toBe(15000);
  });

  it("charges nothing for a plain shirt", () => {
    expect(printSurcharge(createConfig())).toBe(0);
    expect(unitPrice(createConfig())).toBe(85000);
  });

  it("matches the price table of the legacy catalogue", () => {
    const cases: readonly [Config, number][] = [
      [createConfig({ productId: "tshirt", fabricId: "cotton-combed" }), 85000],
      [createConfig({ productId: "jersey", fabricId: "jersey" }), 113000],
      [createConfig({ productId: "polo", fabricId: "lacoste-pique" }), 139000],
      [createConfig({ productId: "crew-neck", fabricId: "fleece" }), 173000],
      [
        createConfig({ productId: "coach-jacket", fabricId: "drill-taslan" }),
        230000,
      ],
      [
        createConfig({
          productId: "tshirt",
          sizeId: "XXL",
          fabricId: "cotton-combed",
        }),
        95000,
      ],
    ];
    for (const [config, expected] of cases) {
      expect(unitPrice(config)).toBe(expected);
    }
  });
});

describe("cart totals", () => {
  const cart = [
    {
      id: "item-1",
      version: 2,
      config: createConfig({ productId: "tshirt", quantity: 2 }),
      thumbnail: null,
    },
    {
      id: "item-2",
      version: 2,
      config: createConfig({ productId: "hoodie", quantity: 1 }),
      thumbnail: null,
    },
  ];

  it("adds the pieces of every line", () => {
    expect(cartSubtotal(cart)).toBe(85000 * 2 + 195000);
  });

  it("adds the shipping fee", () => {
    expect(orderTotal(cart, "reguler")).toBe(cartSubtotal(cart) + 15000);
    expect(orderTotal(cart, "ekspres")).toBe(cartSubtotal(cart) + 30000);
  });

  it("uses the default shipping method", () => {
    expect(orderTotal(cart)).toBe(orderTotal(cart, DEFAULT_SHIPPING_METHOD));
  });

  it("is empty for an empty cart", () => {
    expect(cartSubtotal([])).toBe(0);
    expect(orderTotal([], "reguler")).toBe(15000);
  });
});

describe("shipping methods", () => {
  it("lists the demo couriers", () => {
    expect(SHIPPING_METHODS.map((method) => method.id)).toEqual([
      "reguler",
      "ekspres",
    ]);
  });

  it("returns the fee of a method", () => {
    expect(shippingFee("reguler")).toBe(15000);
    expect(shippingFee("ekspres")).toBe(30000);
  });
});

describe("currency format", () => {
  it("formats an amount as rupiah", () => {
    expect(formatIDR(85000)).toContain("85.000");
    expect(formatIDR(85000)).toContain("Rp");
  });
});
