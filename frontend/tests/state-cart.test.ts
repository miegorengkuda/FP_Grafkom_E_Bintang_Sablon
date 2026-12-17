import { describe, expect, it } from "vitest";
import {
  addItem,
  cartLines,
  cartQuantity,
  createItemId,
  duplicateCartItem,
  findCartItem,
  removeCartItem,
  updateCartItem,
} from "../src/state/cart";
import { createConfig, type Cart } from "../src/state/config";

function emptyCart(): Cart {
  return [];
}

describe("adding to the cart", () => {
  it("appends a new item", () => {
    const result = addItem({
      cart: emptyCart(),
      config: createConfig({ productId: "tshirt" }),
      editingId: null,
      itemId: "item-1",
      thumbnail: null,
    });
    expect(result.cart).toHaveLength(1);
    expect(result.replaced).toBe(false);
    expect(result.item.id).toBe("item-1");
  });

  it("keeps one item when the add button is clicked twice", () => {
    const config = createConfig({ productId: "tshirt" });
    const first = addItem({
      cart: emptyCart(),
      config,
      editingId: null,
      itemId: "item-1",
      thumbnail: null,
    });
    const second = addItem({
      cart: first.cart,
      config,
      editingId: null,
      itemId: "item-1",
      thumbnail: null,
    });
    expect(second.cart).toHaveLength(1);
    expect(second.replaced).toBe(true);
  });

  it("replaces the item that is being edited", () => {
    const config = createConfig({ productId: "tshirt" });
    const added = addItem({
      cart: emptyCart(),
      config,
      editingId: null,
      itemId: "item-1",
      thumbnail: null,
    });
    const edited = addItem({
      cart: added.cart,
      config: createConfig({ productId: "hoodie", sizeId: "XL" }),
      editingId: "item-1",
      itemId: "unused-id",
      thumbnail: "data:image/webp;base64,dGh1bWI",
    });
    expect(edited.cart).toHaveLength(1);
    expect(edited.replaced).toBe(true);
    expect(edited.cart[0]?.config.productId).toBe("hoodie");
    expect(edited.cart[0]?.config.sizeId).toBe("XL");
    expect(edited.cart[0]?.thumbnail).toBe("data:image/webp;base64,dGh1bWI");
  });

  it("appends when the edited item is gone", () => {
    const result = addItem({
      cart: emptyCart(),
      config: createConfig(),
      editingId: "missing-item",
      itemId: "item-1",
      thumbnail: null,
    });
    expect(result.cart).toHaveLength(1);
    expect(result.cart[0]?.id).toBe("missing-item");
  });

  it("keeps different items apart", () => {
    const first = addItem({
      cart: emptyCart(),
      config: createConfig(),
      editingId: null,
      itemId: "item-1",
      thumbnail: null,
    });
    const second = addItem({
      cart: first.cart,
      config: createConfig(),
      editingId: null,
      itemId: "item-2",
      thumbnail: null,
    });
    expect(second.cart).toHaveLength(2);
  });
});

describe("cart item operations", () => {
  const cart: Cart = [
    {
      id: "item-1",
      version: 2,
      config: createConfig({ productId: "tshirt", quantity: 2 }),
      thumbnail: null,
    },
    {
      id: "item-2",
      version: 2,
      config: createConfig({ productId: "polo", quantity: 1 }),
      thumbnail: null,
    },
  ];

  it("updates the config of one item", () => {
    const updated = updateCartItem(
      cart,
      "item-2",
      createConfig({ productId: "hoodie", quantity: 5 }),
    );
    expect(updated).toHaveLength(2);
    expect(updated[1]?.config.productId).toBe("hoodie");
    expect(updated[1]?.config.quantity).toBe(5);
    expect(updated[0]?.config.productId).toBe("tshirt");
  });

  it("removes one item", () => {
    const updated = removeCartItem(cart, "item-1");
    expect(updated).toHaveLength(1);
    expect(updated[0]?.id).toBe("item-2");
  });

  it("duplicates one item under a new identity", () => {
    const updated = duplicateCartItem(cart, "item-1");
    expect(updated).toHaveLength(3);
    expect(updated[1]?.id).not.toBe("item-1");
    expect(updated[1]?.config).toEqual(updated[0]?.config);
  });

  it("finds one item", () => {
    expect(findCartItem(cart, "item-2")?.config.productId).toBe("polo");
    expect(findCartItem(cart, "missing")).toBeNull();
  });

  it("counts the pieces and the lines", () => {
    expect(cartQuantity(cart)).toBe(3);
    expect(cartLines(cart)).toBe(2);
  });

  it("creates unique identities", () => {
    expect(createItemId()).not.toBe(createItemId());
  });
});
