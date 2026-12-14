import { describe, expect, it } from "vitest";
import {
  CART_STORAGE_KEY,
  DRAFT_STORAGE_KEY,
  LEGACY_CART_STORAGE_KEY,
  LEGACY_DRAFT_STORAGE_KEY,
  createConfig,
  createDraft,
  type Draft,
} from "../src/state/config";
import {
  DRAFT_MAX_BYTES,
  loadCart,
  loadDraft,
  saveCart,
  saveDraft,
  type KeyValueStorage,
} from "../src/state/persistence";
import {
  EXPECTED_CART_V2,
  EXPECTED_DRAFT_V2,
  LEGACY_CART_V1,
  LEGACY_DRAFT_V1,
} from "./fixtures/legacy-v1";

class MemoryStorage implements KeyValueStorage {
  readonly entries = new Map<string, string>();

  getItem(key: string): string | null {
    return this.entries.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.entries.set(key, value);
  }

  removeItem(key: string): void {
    this.entries.delete(key);
  }
}

class FullStorage extends MemoryStorage {
  override setItem(): void {
    throw new DOMException("quota", "QuotaExceededError");
  }
}

describe("draft persistence", () => {
  it("round trips a draft", () => {
    const storage = new MemoryStorage();
    const draft = createDraft();
    const saved = saveDraft(draft, storage);
    expect(saved.ok).toBe(true);
    expect(saved.error).toBeNull();

    const loaded = loadDraft(storage);
    expect(loaded.draft).toEqual(draft);
    expect(loaded.migrated).toBe(false);
  });

  it("round trips a hoodie hood placement", () => {
    const storage = new MemoryStorage();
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
    const draft = { ...createDraft(), config };

    expect(saveDraft(draft, storage).ok).toBe(true);
    const loaded = loadDraft(storage);
    expect(loaded.draft.config.productId).toBe("hoodie");
    expect(loaded.draft.config.designs.hood?.name).toBe("Logo");
  });

  it("never writes a thumbnail into the draft", () => {
    const storage = new MemoryStorage();
    const draft = {
      ...createDraft(),
      config: {
        ...createConfig(),
        thumb: "data:image/webp;base64,dGh1bWI",
      },
    } as unknown as ReturnType<typeof createDraft>;

    saveDraft(draft, storage);
    const stored = storage.getItem(DRAFT_STORAGE_KEY) ?? "";
    expect(stored).not.toContain("thumb");
    expect(stored).not.toContain("data:image/webp");
  });

  it("drops the artwork when the draft exceeds the quota budget", () => {
    const storage = new MemoryStorage();
    const artwork = `data:image/png;base64,${"A".repeat(DRAFT_MAX_BYTES)}`;
    const draft = createDraft();
    const withArtwork: Draft = {
      ...draft,
      config: {
        ...draft.config,
        designs: {
          front: {
            id: "design-front",
            name: "Logo",
            image: artwork,
            source: "upload",
            inkId: "dtf",
            x: 0,
            y: 0,
            scale: 1,
            rotation: 0,
          },
        },
      },
    };

    saveDraft(withArtwork, storage);
    const stored = storage.getItem(DRAFT_STORAGE_KEY) ?? "";
    expect(stored.length).toBeLessThan(artwork.length);
    expect(stored).not.toContain("base64");

    const loaded = loadDraft(storage);
    expect(loaded.draft.config.designs.front?.name).toBe("Logo");
    expect(loaded.draft.config.designs.front?.image).toBe("");
  });

  it("reports a full storage", () => {
    const result = saveDraft(createDraft(), new FullStorage());
    expect(result.ok).toBe(false);
    expect(result.error).toBe("quota");
  });

  it("reports missing storage", () => {
    const result = saveDraft(createDraft(), null);
    expect(result.ok).toBe(false);
    expect(result.error).toBe("unavailable");
    expect(loadDraft(null).error).toBe("unavailable");
  });

  it("survives a damaged payload", () => {
    const storage = new MemoryStorage();
    storage.setItem(DRAFT_STORAGE_KEY, "{not json");
    const loaded = loadDraft(storage);
    expect(loaded.draft.config).toEqual(createConfig());
  });

  it("normalizes a damaged draft payload", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({ version: 2, config: { productId: "nope" } }),
    );
    const loaded = loadDraft(storage);
    expect(loaded.draft.config.productId).toBe("tshirt");
  });

  it("migrates a legacy v1 draft and removes the legacy key", () => {
    const storage = new MemoryStorage();
    storage.setItem(LEGACY_DRAFT_STORAGE_KEY, JSON.stringify(LEGACY_DRAFT_V1));

    const loaded = loadDraft(storage);
    expect(loaded.migrated).toBe(true);
    expect(loaded.draft).toEqual(EXPECTED_DRAFT_V2);
    expect(storage.getItem(LEGACY_DRAFT_STORAGE_KEY)).toBeNull();
    expect(storage.getItem(DRAFT_STORAGE_KEY)).not.toBeNull();
  });

  it("keeps the version 2 draft when both keys exist", () => {
    const storage = new MemoryStorage();
    storage.setItem(LEGACY_DRAFT_STORAGE_KEY, JSON.stringify(LEGACY_DRAFT_V1));
    storage.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({
        version: 2,
        config: createConfig({ productId: "polo" }),
        editingId: null,
      }),
    );

    const loaded = loadDraft(storage);
    expect(loaded.migrated).toBe(false);
    expect(loaded.draft.config.productId).toBe("polo");
  });

  it("keeps a payload written by a newer schema untouched", () => {
    const storage = new MemoryStorage();
    const payload = JSON.stringify({
      version: 3,
      config: createConfig({ productId: "polo" }),
      editingId: null,
    });
    storage.setItem(DRAFT_STORAGE_KEY, payload);

    const loaded = loadDraft(storage);
    expect(loaded.draft.config.productId).toBe("tshirt");
    expect(storage.getItem(DRAFT_STORAGE_KEY)).toBe(payload);
  });
});

describe("cart persistence", () => {
  it("round trips a cart", () => {
    const storage = new MemoryStorage();
    const saved = saveCart(EXPECTED_CART_V2, storage);
    expect(saved.ok).toBe(true);

    const loaded = loadCart(storage);
    expect(loaded.cart).toEqual(EXPECTED_CART_V2);
    expect(loaded.migrated).toBe(false);
  });

  it("reports a full storage", () => {
    const result = saveCart(EXPECTED_CART_V2, new FullStorage());
    expect(result.ok).toBe(false);
    expect(result.error).toBe("quota");
  });

  it("reports missing storage", () => {
    expect(loadCart(null).error).toBe("unavailable");
    expect(saveCart(EXPECTED_CART_V2, null).error).toBe("unavailable");
  });

  it("migrates a legacy v1 cart and removes the legacy key", () => {
    const storage = new MemoryStorage();
    storage.setItem(LEGACY_CART_STORAGE_KEY, JSON.stringify(LEGACY_CART_V1));

    const loaded = loadCart(storage);
    expect(loaded.migrated).toBe(true);
    expect(loaded.cart).toEqual(EXPECTED_CART_V2);
    expect(storage.getItem(LEGACY_CART_STORAGE_KEY)).toBeNull();
    expect(storage.getItem(CART_STORAGE_KEY)).not.toBeNull();
  });

  it("drops duplicate items from a damaged cart payload", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify([
        {
          id: "a",
          version: 2,
          config: createConfig(),
          thumbnail: null,
        },
        {
          id: "a",
          version: 2,
          config: createConfig(),
          thumbnail: null,
        },
      ]),
    );
    expect(loadCart(storage).cart).toHaveLength(1);
  });

  it("keeps a cart payload written by a newer schema untouched", () => {
    const storage = new MemoryStorage();
    const payload = JSON.stringify([
      {
        id: "a",
        version: 3,
        config: createConfig({ productId: "polo" }),
        thumbnail: null,
      },
    ]);
    storage.setItem(CART_STORAGE_KEY, payload);

    expect(loadCart(storage).cart).toEqual([]);
    expect(storage.getItem(CART_STORAGE_KEY)).toBe(payload);
  });
});
