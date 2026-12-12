import { addItem, type AddItemResult } from "./cart";
import { isSizeId } from "../data";
import {
  CART_SCHEMA_VERSION,
  DEFAULT_SIZE_ID,
  DRAFT_SCHEMA_VERSION,
  normalizeQuantity,
  type Cart,
  type CartItem,
  type Draft,
} from "./config";

/** Draft that edits an existing cart item. */
export function draftForEdit(item: CartItem): Draft {
  return {
    version: DRAFT_SCHEMA_VERSION,
    config: item.config,
    editingId: item.id,
  };
}

export interface AddDraftInput {
  readonly draft: Draft;
  readonly cart: Cart;
  readonly itemId: string;
  readonly thumbnail: string | null;
}

/** Add the current draft to the cart, replacing the item being edited. */
export function addDraftToCart(input: AddDraftInput): AddItemResult {
  return addItem({
    cart: input.cart,
    config: input.draft.config,
    editingId: input.draft.editingId,
    itemId: input.itemId,
    thumbnail: input.thumbnail,
  });
}

/** Change the quantity of one cart line, clamped to the contract range. */
export function updateCartQuantity(
  cart: Cart,
  id: string,
  quantity: unknown,
): Cart {
  const next = normalizeQuantity(quantity);
  return cart.map((item) =>
    item.id === id
      ? {
          ...item,
          version: CART_SCHEMA_VERSION,
          config: { ...item.config, quantity: next },
        }
      : item,
  );
}

/** Change the size of one cart line, falling back to the default size when invalid. */
export function updateCartSize(
  cart: Cart,
  id: string,
  sizeId: unknown,
): Cart {
  const next = isSizeId(sizeId) ? sizeId : DEFAULT_SIZE_ID;
  return cart.map((item) =>
    item.id === id
      ? {
          ...item,
          version: CART_SCHEMA_VERSION,
          config: { ...item.config, sizeId: next },
        }
      : item,
  );
}

/** Drop the editing identity without touching the composed config. */
export function clearEditing(draft: Draft): Draft {
  return draft.editingId === null ? draft : { ...draft, editingId: null };
}
