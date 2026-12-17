import { describe, expect, it } from "vitest";
import {
  addDraftToCart,
  clearEditing,
  draftForEdit,
  updateCartQuantity,
  updateCartSize,
} from "../src/state/studio";
import { addItem } from "../src/state/cart";
import {
  createConfig,
  createDraft,
  type Cart,
  type CartItem,
} from "../src/state/config";

function cartWithItem(): Cart {
  return addItem({
    cart: [],
    config: createConfig({ productId: "polo", quantity: 2 }),
    editingId: null,
    itemId: "item-1",
    thumbnail: "data:image/webp;base64,AAAA",
  }).cart;
}

describe("editing a cart item", () => {
  it("builds a draft that carries the editing id", () => {
    const item = cartWithItem()[0] as CartItem;
    const draft = draftForEdit(item);
    expect(draft.editingId).toBe("item-1");
    expect(draft.config.productId).toBe("polo");
    expect(draft.config.quantity).toBe(2);
  });

  it("keeps the config free of any item id", () => {
    const item = cartWithItem()[0] as CartItem;
    const draft = draftForEdit(item);
    expect("id" in draft.config).toBe(false);
    expect("thumbnail" in draft.config).toBe(false);
  });

  it("clears the editing id without touching the config", () => {
    const item = cartWithItem()[0] as CartItem;
    const draft = draftForEdit(item);
    const cleared = clearEditing(draft);
    expect(cleared.editingId).toBeNull();
    expect(cleared.config).toEqual(draft.config);
  });
});

describe("adding a draft to the cart", () => {
  it("appends a new item and stores the thumbnail", () => {
    const draft = createDraft();
    const result = addDraftToCart({
      draft,
      cart: [],
      itemId: "item-new",
      thumbnail: "data:image/webp;base64,BBBB",
    });
    expect(result.cart).toHaveLength(1);
    expect(result.cart[0]?.id).toBe("item-new");
    expect(result.cart[0]?.thumbnail).toBe("data:image/webp;base64,BBBB");
  });

  it("replaces the edited item instead of appending", () => {
    const draft = draftForEdit(cartWithItem()[0] as CartItem);
    const result = addDraftToCart({
      draft: {
        ...draft,
        config: { ...draft.config, productId: "hoodie" },
      },
      cart: cartWithItem(),
      itemId: "ignored",
      thumbnail: null,
    });
    expect(result.cart).toHaveLength(1);
    expect(result.replaced).toBe(true);
    expect(result.cart[0]?.config.productId).toBe("hoodie");
  });
});

describe("updating a cart quantity", () => {
  it("clamps the quantity to the contract range", () => {
    const cart = cartWithItem();
    const high = updateCartQuantity(cart, "item-1", 500);
    expect(high[0]?.config.quantity).toBe(99);

    const low = updateCartQuantity(cart, "item-1", 0);
    expect(low[0]?.config.quantity).toBe(1);

    const broken = updateCartQuantity(cart, "item-1", "abc");
    expect(broken[0]?.config.quantity).toBe(1);
  });

  it("leaves other lines alone", () => {
    const cart = addItem({
      cart: cartWithItem(),
      config: createConfig({ productId: "tshirt" }),
      editingId: null,
      itemId: "item-2",
      thumbnail: null,
    }).cart;
    const next = updateCartQuantity(cart, "item-1", 5);
    expect(next[1]?.config.quantity).toBe(1);
    expect(next[0]?.config.quantity).toBe(5);
  });
});

describe("updating a cart size", () => {
  it("changes only the targeted line size and falls back for invalid values", () => {
    const cart = addItem({
      cart: cartWithItem(),
      config: createConfig({ productId: "tshirt", sizeId: "S" }),
      editingId: null,
      itemId: "item-2",
      thumbnail: null,
    }).cart;

    const resized = updateCartSize(cart, "item-1", "XL");
    expect(resized[0]?.config.sizeId).toBe("XL");
    expect(resized[1]?.config.sizeId).toBe("S");

    const invalid = updateCartSize(resized, "item-1", "XXXL");
    expect(invalid[0]?.config.sizeId).toBe("M");
  });
});
