import { useCallback, useRef, useState } from "react";
import type { InkId, SizeId, ZoneId } from "../data";
import {
  addAsset,
  assetsFromConfig,
  ASSET_SCHEMA_VERSION,
  removeAsset,
  stripAssetFromConfig,
  type AssetLibrary,
  type SavedAsset,
  type SavedAssetInput,
} from "../state/assets";
import { loadAssets, saveAssets } from "../state/asset-storage";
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
  addZoneLayer as addZoneLayerToConfig,
  clearZoneLayers as clearZoneLayersInConfig,
  createPrintLayerId,
  patchDesign,
  placeDesign,
  reorderZoneLayer as reorderZoneLayerInConfig,
  removeZoneLayer as removeZoneLayerInConfig,
  updateZoneLayer as updateZoneLayerInConfig,
  zoneLayers,
  type DesignInput,
  type LayerOrder,
  type PrintLayerInput,
  type PrintLayerPatch,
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
  updateCartSize,
} from "../state/studio";

export interface StudioApi {
  readonly draft: Draft;
  readonly cart: Cart;
  readonly storageError: StorageError | null;
  readonly editing: boolean;
  /** Layer currently selected in the 2D panel editor. */
  readonly activeLayerId: string | null;
  updateConfig(patch: Partial<Config>): void;
  placeDesign(zone: ZoneId, input: DesignInput): void;
  /** Append a new decal layer to a zone and select it. */
  addZoneLayer(zone: ZoneId, input: PrintLayerInput): void;
  patchDesign(zone: ZoneId, patch: Partial<DesignPlacement>): void;
  updateZoneLayer(zone: ZoneId, layerId: string, patch: PrintLayerPatch): void;
  removeZoneLayer(zone: ZoneId, layerId: string): void;
  reorderZoneLayer(zone: ZoneId, layerId: string, order: LayerOrder): void;
  clearZoneLayers(zone: ZoneId): void;
  removeDesign(zone: ZoneId): void;
  setActiveLayerId(layerId: string | null): void;
  setInk(zone: ZoneId, inkId: InkId): void;
  setLayerInk(zone: ZoneId, layerId: string, inkId: InkId): void;
  cancelEdit(): void;
  /** Returns false when the guard blocks a double click. */
  addToCart(thumbnail: string | null): boolean;
  /** Add to cart and return the stable cart item id for snapshot caching. */
  addToCartWithId(thumbnail: string | null): string | null;
  editItem(id: string): void;
  duplicateItem(id: string): void;
  removeItem(id: string): void;
  setItemQuantity(id: string, quantity: unknown): void;
  setItemSize(id: string, sizeId: SizeId): void;
  clearCart(): void;
  resetDraft(): void;
  /** Saved artwork, newest first, independent of any placement. */
  readonly assets: readonly SavedAsset[];
  /** Save artwork to the library; the URL is the identity of an entry. */
  saveAsset(input: SavedAssetInput): void;
  /** Remove a saved asset and every placement that uses its artwork. */
  deleteAsset(id: string): void;
  dismissStorageError(): void;
}

interface StudioState {
  readonly draft: Draft;
  readonly cart: Cart;
  readonly assets: AssetLibrary;
  readonly error: StorageError | null;
}

function readStudio(): StudioState {
  const draft = loadDraft();
  const cart = loadCart();
  const assets = loadAssets();
  // A first visit seeds the library from the draft, so artwork that is placed
  // today stays reachable until the customer deletes it.
  const library = assets.missing
    ? {
        version: ASSET_SCHEMA_VERSION,
        assets: assetsFromConfig(draft.draft.config),
      }
    : assets.library;
  return {
    draft: draft.draft,
    cart: cart.cart,
    assets: library,
    error: draft.error ?? cart.error ?? assets.error,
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
  const [activeLayerId, setActiveLayerIdState] = useState<string | null>(null);
  const stateRef = useRef(state);
  const activeLayerIdRef = useRef<string | null>(null);
  const pendingItemId = useRef(createItemId());
  const addLock = useRef(false);

  const commit = useCallback((next: StudioState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const setActiveLayerId = useCallback((layerId: string | null) => {
    activeLayerIdRef.current = layerId;
    setActiveLayerIdState(layerId);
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

  const commitAssets = useCallback(
    (updater: (library: AssetLibrary) => AssetLibrary) => {
      const current = stateRef.current;
      const assets = updater(current.assets);
      if (assets === current.assets) {
        return;
      }
      commit({ ...current, assets });
      const result = saveAssets(assets);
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

  const addLayer = useCallback(
    (zone: ZoneId, input: PrintLayerInput) => {
      const id =
        typeof input.id === "string" && input.id.length > 0
          ? input.id
          : createPrintLayerId(zone);
      commitDraft((draft) => ({
        ...draft,
        config: addZoneLayerToConfig(draft.config, zone, { ...input, id }),
      }));
      setActiveLayerId(id);
    },
    [commitDraft, setActiveLayerId],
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

  const updateLayer = useCallback(
    (zone: ZoneId, layerId: string, next: PrintLayerPatch) => {
      commitDraft((draft) => ({
        ...draft,
        config: updateZoneLayerInConfig(draft.config, zone, layerId, next),
      }));
    },
    [commitDraft],
  );

  const removeLayer = useCallback(
    (zone: ZoneId, layerId: string) => {
      const current = stateRef.current.draft.config.designs[zone];
      const layers = zoneLayers(current);
      const index = layers.findIndex((layer) => layer.id === layerId);
      const nextLayer =
        index === -1 ? null : (layers[index + 1] ?? layers[index - 1] ?? null);
      commitDraft((draft) => ({
        ...draft,
        config: removeZoneLayerInConfig(draft.config, zone, layerId),
      }));
      if (activeLayerIdRef.current === layerId) {
        setActiveLayerId(nextLayer?.id ?? null);
      }
    },
    [commitDraft, setActiveLayerId],
  );

  const reorderLayer = useCallback(
    (zone: ZoneId, layerId: string, order: LayerOrder) => {
      commitDraft((draft) => ({
        ...draft,
        config: reorderZoneLayerInConfig(draft.config, zone, layerId, order),
      }));
    },
    [commitDraft],
  );

  const clearLayers = useCallback(
    (zone: ZoneId) => {
      const current = stateRef.current.draft.config.designs[zone];
      const activeBelongsToZone = Boolean(
        current && zoneLayers(current).some((layer) => layer.id === activeLayerIdRef.current),
      );
      commitDraft((draft) => ({
        ...draft,
        config: clearZoneLayersInConfig(draft.config, zone),
      }));
      if (activeBelongsToZone) {
        setActiveLayerId(null);
      }
    },
    [commitDraft, setActiveLayerId],
  );

  const remove = useCallback(
    (zone: ZoneId) => {
      clearLayers(zone);
    },
    [clearLayers],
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

  const setLayerInk = useCallback(
    (zone: ZoneId, layerId: string, inkId: InkId) => {
      commitDraft((draft) => ({
        ...draft,
        config: updateZoneLayerInConfig(draft.config, zone, layerId, { inkId }),
      }));
    },
    [commitDraft],
  );

  const cancelEdit = useCallback(() => {
    commitDraft(clearEditing);
    setActiveLayerId(null);
  }, [commitDraft, setActiveLayerId]);

  const addToCartWithId = useCallback(
    (thumbnail: string | null): string | null => {
      if (addLock.current) {
        return null;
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
      setActiveLayerId(null);
      globalThis.setTimeout(() => {
        addLock.current = false;
      }, ADD_LOCK_MS);
      return result.item.id;
    },
    [commit, fail, setActiveLayerId],
  );

  const addToCart = useCallback(
    (thumbnail: string | null): boolean =>
      addToCartWithId(thumbnail) !== null,
    [addToCartWithId],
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
      setActiveLayerId(null);
    },
    [commitDraft, setActiveLayerId],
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

  const setItemSize = useCallback(
    (id: string, sizeId: SizeId) => {
      commitCart((cart) => updateCartSize(cart, id, sizeId));
    },
    [commitCart],
  );

  const clearCart = useCallback(() => {
    commitCart(() => []);
  }, [commitCart]);

  const resetDraft = useCallback(() => {
    commitDraft(() => createDraft());
    setActiveLayerId(null);
  }, [commitDraft, setActiveLayerId]);

  const saveAsset = useCallback(
    (input: SavedAssetInput) => {
      commitAssets((library) => addAsset(library, input));
    },
    [commitAssets],
  );

  const deleteAsset = useCallback(
    (id: string) => {
      const target = stateRef.current.assets.assets.find(
        (asset) => asset.id === id,
      );
      commitAssets((library) => removeAsset(library, id));
      if (!target) {
        return;
      }
      // Deleting a file also removes the placements that use its artwork.
      commitDraft((draft) => {
        const config = stripAssetFromConfig(draft.config, target.url);
        return config === draft.config ? draft : { ...draft, config };
      });
    },
    [commitAssets, commitDraft],
  );

  const dismissStorageError = useCallback(() => {
    commit({ ...stateRef.current, error: null });
  }, [commit]);

  return {
    draft: state.draft,
    cart: state.cart,
    assets: state.assets.assets,
    storageError: state.error,
    editing: state.draft.editingId !== null,
    activeLayerId,
    updateConfig,
    placeDesign: place,
    addZoneLayer: addLayer,
    patchDesign: patch,
    updateZoneLayer: updateLayer,
    removeZoneLayer: removeLayer,
    reorderZoneLayer: reorderLayer,
    clearZoneLayers: clearLayers,
    removeDesign: remove,
    setActiveLayerId,
    setInk,
    setLayerInk,
    cancelEdit,
    addToCart,
    addToCartWithId,
    editItem,
    duplicateItem,
    removeItem,
    setItemQuantity,
    setItemSize,
    clearCart,
    resetDraft,
    saveAsset,
    deleteAsset,
    dismissStorageError,
  };
}
