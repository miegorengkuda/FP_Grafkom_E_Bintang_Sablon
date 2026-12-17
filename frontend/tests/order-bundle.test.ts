import { afterEach, describe, expect, it } from "vitest";
import { createZipBytes } from "../src/lib/zip";
import { addItem } from "../src/state/cart";
import { createOrder } from "../src/state/checkout";
import { createConfig, type Cart } from "../src/state/config";
import {
  clearHighResMemoryStore,
  putHighResArtwork,
} from "../src/state/highres-store";
import {
  aggregateSizeBreakdown,
  collectRawUploadArtifacts,
  createOrderBundle,
  createWorkshopSummary,
  groupCartByDesign,
  serializeOrderBundle,
  type OrderArtifact,
} from "../src/state/order-bundle";
import {
  clearOrderMemoryStore,
  loadOrderArtifacts,
  loadOrderBundle,
  saveOrderBundle,
} from "../src/state/order-store";

const FORM = {
  name: "Bintang Ilham",
  email: "bintang@example.com",
  address: "Jalan Grafika No. 7, Surabaya",
  shipping: "reguler" as const,
  payment: "transfer" as const,
};

function configFor(size: "S" | "M", quantity: number) {
  const config = createConfig({
    productId: "hoodie",
    sizeId: size,
    colorId: "biru-tinta",
    fabricId: "fleece",
    quantity,
    designs: {
      front: {
        id: "design-front",
        name: "Logo",
        image: "data:image/png;base64,LOGO",
        source: "upload",
        inkId: "dtf",
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
      },
    },
  });
  return config;
}

function sampleCart(): Cart {
  const first = addItem({
    cart: [],
    config: configFor("S", 2),
    editingId: null,
    itemId: "item-s",
    thumbnail: null,
  });
  return addItem({
    cart: first.cart,
    config: configFor("M", 3),
    editingId: null,
    itemId: "item-m",
    thumbnail: null,
  }).cart;
}

afterEach(() => {
  clearOrderMemoryStore();
  clearHighResMemoryStore();
});

describe("order bundle records", () => {
  it("aggregates identical designs by size", () => {
    const cart = sampleCart();
    const groups = groupCartByDesign(cart);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.sizeBreakdown).toEqual({
      S: 2,
      M: 3,
      L: 0,
      XL: 0,
      XXL: 0,
    });
    expect(aggregateSizeBreakdown(cart)).toEqual(groups[0]?.sizeBreakdown);
  });

  it("generates readable JSON and a workshop summary", () => {
    const cart = sampleCart();
    const receipt = createOrder(cart, FORM, {
      id: "BS-TEST0001",
      createdAt: "2026-12-14T00:00:00.000Z",
    });
    const group = groupCartByDesign(cart)[0];
    expect(group).toBeDefined();
    if (!group) {
      return;
    }
    const bundle = createOrderBundle({
      orderId: receipt.id,
      designId: group.designId,
      createdAt: receipt.createdAt,
      status: "paid_ready_for_production",
      customer: {
        name: receipt.name,
        email: receipt.email,
        address: receipt.address,
      },
      shipping: {
        methodId: receipt.shipping,
        label: "Reguler",
        fee: receipt.shippingFee,
      },
      config: group.representative.config,
      sizeBreakdown: group.sizeBreakdown,
      printSpecs: [
        {
          zoneId: "front",
          zoneLabel: "Depan",
          inkIds: ["dtf"],
          inkMethods: ["DTF"],
          printSizeTier: "Logo",
          widthCm: 30,
          heightCm: 40,
          widthPx: 3543,
          heightPx: 4724,
          requestedDpi: 300,
          actualDpi: 300,
          assetFilename: "front-print.png",
        },
      ],
      assets: [
        {
          filename: "front-print.png",
          path: `orders/${group.designId}/front-print.png`,
          kind: "print",
          mimeType: "image/png",
        },
      ],
      receipt,
    });
    const json = serializeOrderBundle(bundle);
    const summary = createWorkshopSummary(bundle);

    expect(JSON.parse(json)).toMatchObject({
      orderId: "BS-TEST0001",
      designId: group.designId,
      status: "paid_ready_for_production",
      garment: {
        productLabel: "Hoodie",
        colorLabel: "Navy",
        fabricLabel: "Fleece",
      },
    });
    expect(summary).toContain("# Workshop Handoff — BS-TEST0001");
    expect(summary).toContain("S: 2 · M: 3");
    expect(summary).toContain("front-print.png");
  });

  it("includes raw uploads only when requested", async () => {
    const config = configFor("S", 1);
    const design = config.designs.front;
    expect(design).toBeDefined();
    if (!design) {
      return;
    }
    const layer = design.layers?.[0];
    expect(layer).toBeDefined();
    if (!layer) {
      return;
    }
    await putHighResArtwork(
      layer.url,
      new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }),
    );

    const included = await collectRawUploadArtifacts(config, "design-1", true);
    const excluded = await collectRawUploadArtifacts(config, "design-1", false);
    expect(included).toHaveLength(1);
    expect(included[0]?.path).toBe("orders/design-1/raw-front-1.png");
    expect(excluded).toHaveLength(0);
  });
});

describe("client-side order persistence and ZIP", () => {
  it("stores a bundle and blobs in the in-memory fallback", async () => {
    const cart = sampleCart();
    const receipt = createOrder(cart, FORM, { id: "BS-STORE0001" });
    const group = groupCartByDesign(cart)[0];
    expect(group).toBeDefined();
    if (!group) {
      return;
    }
    const bundle = createOrderBundle({
      orderId: receipt.id,
      designId: group.designId,
      customer: {
        name: receipt.name,
        email: receipt.email,
        address: receipt.address,
      },
      shipping: {
        methodId: receipt.shipping,
        label: "Reguler",
        fee: receipt.shippingFee,
      },
      config: group.representative.config,
      printSpecs: [],
      assets: [],
      receipt,
    });
    const artifact: OrderArtifact = {
      path: `orders/${group.designId}/front-print.png`,
      blob: new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }),
      mimeType: "image/png",
    };
    await saveOrderBundle(bundle, [artifact]);

    expect((await loadOrderBundle(group.designId))?.orderId).toBe(
      "BS-STORE0001",
    );
    const artifacts = await loadOrderArtifacts(group.designId);
    expect(artifacts.get(artifact.path)?.size).toBe(3);
  });

  it("builds a ZIP with the orders/design path structure", async () => {
    const path = "orders/design-1/front-print.png";
    const bytes = await createZipBytes([
      { path, data: new Uint8Array([1, 2, 3]) },
      { path: "orders/design-1/order-spec.json", data: "{}" },
    ]);
    const text = new TextDecoder().decode(bytes);
    expect(new DataView(bytes.buffer).getUint32(0, true)).toBe(0x04034b50);
    expect(text).toContain(path);
    expect(text).toContain("orders/design-1/order-spec.json");
  });
});
