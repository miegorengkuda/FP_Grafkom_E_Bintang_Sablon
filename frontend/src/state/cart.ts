import {
  CART_SCHEMA_VERSION,
  type Cart,
  type CartItem,
  type Config,
} from "./config";

export interface AddItemInput {
  readonly cart: Cart;
  readonly config: Config;
  /**
   * Identity of the cart item that is being edited, or null when a new item
   * is composed. The editing id never lives inside the config.
   */
  readonly editingId: string | null;
  /**
   * Identity of the new item. Keep it stable until the add succeeded, so a
   * second click replaces the item instead of adding another one.
   */
  readonly itemId: string;
  readonly thumbnail: string | null;
}

export interface AddItemResult {
  readonly cart: Cart;
  readonly item: CartItem;
  /** True when an existing item was replaced instead of a new one appended. */
  readonly replaced: boolean;
}

/** Fresh identity for a cart item. */
export function createItemId(): string {
  return globalThis.crypto.randomUUID();
}

/**
 * Add a config to the cart.
 *
 * Editing an item replaces the item with the same id. Adding a new item
 * replaces an item that already carries the same id, which keeps a fast
 * double click from creating two identical lines.
 */
export function addItem(input: AddItemInput): AddItemResult {
  const targetId = input.editingId ?? input.itemId;
  const item: CartItem = {
    id: targetId,
    version: CART_SCHEMA_VERSION,
    config: input.config,
    thumbnail: input.thumbnail,
  };
  const index = input.cart.findIndex((candidate) => candidate.id === targetId);
  if (index === -1) {
    return { cart: [...input.cart, item], item, replaced: false };
  }
  const cart = input.cart.map((candidate, position) =>
    position === index ? item : candidate,
  );
  return { cart, item, replaced: true };
}

/** Replace the config of one cart item. */
export function updateCartItem(
  cart: Cart,
  id: string,
  config: Config,
): Cart {
  return cart.map((item) =>
    item.id === id
      ? { ...item, version: CART_SCHEMA_VERSION, config }
      : item,
  );
}

/** Remove one cart item. */
export function removeCartItem(cart: Cart, id: string): Cart {
  return cart.filter((item) => item.id !== id);
}

/** Copy one cart item under a new identity. */
export function duplicateCartItem(cart: Cart, id: string): Cart {
  const source = cart.find((item) => item.id === id);
  if (!source) {
    return cart;
  }
  const copy: CartItem = {
    ...source,
    id: createItemId(),
    version: CART_SCHEMA_VERSION,
  };
  const index = cart.findIndex((item) => item.id === id);
  return [...cart.slice(0, index + 1), copy, ...cart.slice(index + 1)];
}

/** Find one cart item by id. */
export function findCartItem(cart: Cart, id: string): CartItem | null {
  return cart.find((item) => item.id === id) ?? null;
}

/** Number of pieces in the cart. */
export function cartQuantity(cart: Cart): number {
  return cart.reduce((sum, item) => sum + item.config.quantity, 0);
}

/** Number of lines in the cart. */
export function cartLines(cart: Cart): number {
  return cart.length;
}
