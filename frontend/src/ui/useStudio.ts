import { useCallback, useRef, useState } from "react";
import type { InkId, ZoneId } from "../data";
import { createItemId, duplicateCartItem, removeCartItem } from "../state/cart";
import {
  createDraft,
  normalizeConfig,
  type Cart,
  type Config,
  type DesignPlacement,
  type Draft,
} from "../state/config";
import {
  patchDesign,
  placeDesign,
  removeDesign,
  type DesignInput,
} from "../state/design";
import {
  loadCart,
  loadDraft,
  saveCart,
  saveDraft,
  type StorageError,
} from "../state/persistence";
import {
  addDraftToCart,
  clearEditing,
  draftForEdit,
  updateCartQuantity,
} from "../state/studio";

export interface StudioApi {
  readonly draft: Draft;
  readonly cart: Cart;
  readonly storageError: StorageError | null;
  readonly editing: boolean;
  updateConfig(patch: Partial<Config>): void;
  placeDesign(zone: ZoneId, input: DesignInput): void;
  patchDesign(zone: ZoneId, patch: Partial<DesignPlacement>): void;
  removeDesign(zone: ZoneId): void;
  setInk(zone: ZoneId, inkId: InkId): void;
  cancelEdit(): void;
  /** Returns false when the guard blocks a double click. */
  addToCart(thumbnail: string | null): boolean;
  editItem(id: string): void;
  duplicateItem(id: string): void;
  removeItem(id: string): void;
  setItemQuantity(id: string, quantity: unknown): void;
  clearCart(): void;
  resetDraft(): void;
  dismissStorageError(): void;
}

interface StudioState {
  readonly draft: Draft;
  readonly cart: Cart;
  readonly error: StorageError | null;
}

function readStudio(): StudioState {
  const draft = loadDraft();
  const cart = loadCart();
  return {
    draft: draft.draft,
    cart: cart.cart,
    error: draft.error ?? cart.error,
  };
}

/** How long the add button ignores a second click. */
const ADD_LOCK_MS = 400;

/**
 * Draft and cart state for the studio. The draft is persisted without
 * thumbnails, the cart with them, exactly as the state contracts require.
 * Persistence happens in the action handlers so no effect writes state.
 */
export function useStudio(): StudioApi {
  const [state, setState] = useState<StudioState>(readStudio);
  const stateRef = useRef(state);
  const pendingItemId = useRef(createItemId());
  const addLock = useRef(false);

  const commit = useCallback((next: StudioState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const fail = useCallback(
    (error: StorageError | null) => {
      if (!error) {
        return;
      }
      const current = stateRef.current;
      if (current.error === error) {
        return;
      }
      commit({ ...current, error });
    },
    [commit],
  );

  const commitDraft = useCallback(
    (updater: (draft: Draft) => Draft) => {
      const current = stateRef.current;
      const draft = updater(current.draft);
      if (draft === current.draft) {
        return;
      }
      commit({ ...current, draft });
      const result = saveDraft(draft);
      if (!result.ok) {
        fail(result.error);
      }
    },
    [commit, fail],
  );

  const commitCart = useCallback(
    (updater: (cart: Cart) => Cart) => {
      const current = stateRef.current;
      const cart = updater(current.cart);
      if (cart === current.cart) {
        return;
      }
      commit({ ...current, cart });
      const result = saveCart(cart);
      if (!result.ok) {
        fail(result.error);
      }
    },
    [commit, fail],
  );

  const updateConfig = useCallback(
    (patch: Partial<Config>) => {
      commitDraft((draft) => ({
        ...draft,
        config: normalizeConfig({ ...draft.config, ...patch }),
      }));
    },
    [commitDraft],
  );

  const place = useCallback(
    (zone: ZoneId, input: DesignInput) => {
      commitDraft((draft) => ({
        ...draft,
        config: placeDesign(draft.config, zone, input),
      }));
    },
    [commitDraft],
  );

  const patch = useCallback(
    (zone: ZoneId, next: Partial<DesignPlacement>) => {
      commitDraft((draft) => ({
        ...draft,
        config: patchDesign(draft.config, zone, next),
      }));
    },
    [commitDraft],
  );

  const remove = useCallback(
    (zone: ZoneId) => {
      commitDraft((draft) => ({
        ...draft,
        config: removeDesign(draft.config, zone),
      }));
    },
    [commitDraft],
  );

  const setInk = useCallback(
    (zone: ZoneId, inkId: InkId) => {
      commitDraft((draft) => ({
        ...draft,
        config: patchDesign(draft.config, zone, { inkId }),
      }));
    },
    [commitDraft],
  );

  const cancelEdit = useCallback(() => {
    commitDraft(clearEditing);
  }, [commitDraft]);

  const addToCart = useCallback(
    (thumbnail: string | null): boolean => {
      if (addLock.current) {
        return false;
      }
      addLock.current = true;
      const current = stateRef.current;
      const result = addDraftToCart({
        draft: current.draft,
        cart: current.cart,
        itemId: pendingItemId.current,
        thumbnail,
      });
      const draft = clearEditing(current.draft);
      commit({ ...current, draft, cart: result.cart });
      const draftSave = saveDraft(draft);
      const cartSave = saveCart(result.cart);
      fail(draftSave.error ?? cartSave.error);
      pendingItemId.current = createItemId();
      globalThis.setTimeout(() => {
        addLock.current = false;
      }, ADD_LOCK_MS);
      return true;
    },
    [commit, fail],
  );

  const editItem = useCallback(
    (id: string) => {
      const item = stateRef.current.cart.find(
        (candidate) => candidate.id === id,
      );
      if (!item) {
        return;
      }
      commitDraft(() => draftForEdit(item));
    },
    [commitDraft],
  );

  const duplicateItem = useCallback(
    (id: string) => {
      commitCart((cart) => duplicateCartItem(cart, id));
    },
    [commitCart],
  );

  const removeItem = useCallback(
    (id: string) => {
      commitCart((cart) => removeCartItem(cart, id));
      commitDraft((draft) =>
        draft.editingId === id ? clearEditing(draft) : draft,
      );
    },
    [commitCart, commitDraft],
  );

  const setItemQuantity = useCallback(
    (id: string, quantity: unknown) => {
      commitCart((cart) => updateCartQuantity(cart, id, quantity));
    },
    [commitCart],
  );

  const clearCart = useCallback(() => {
    commitCart(() => []);
  }, [commitCart]);

  const resetDraft = useCallback(() => {
    commitDraft(() => createDraft());
  }, [commitDraft]);

  const dismissStorageError = useCallback(() => {
    commit({ ...stateRef.current, error: null });
  }, [commit]);

  return {
    draft: state.draft,
    cart: state.cart,
    storageError: state.error,
    editing: state.draft.editingId !== null,
    updateConfig,
    placeDesign: place,
    patchDesign: patch,
    removeDesign: remove,
    setInk,
    cancelEdit,
    addToCart,
    editItem,
    duplicateItem,
    removeItem,
    setItemQuantity,
    clearCart,
    resetDraft,
    dismissStorageError,
  };
}
