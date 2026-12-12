import { describe, expect, it } from "vitest";
import { createConfig, type Config } from "../src/state/config";
import { addZoneLayer, zoneLayers } from "../src/state/design";
import {
  addAsset,
  assetUsage,
  assetsFromConfig,
  emptyAssetLibrary,
  isSavedAssetSource,
  ASSET_MAX_BYTES,
  normalizeAssetLibrary,
  normalizeSavedAsset,
  removeAsset,
  stripAssetFromConfig,
} from "../src/state/assets";
import {
  ASSET_STORAGE_KEY,
  loadAssets,
  saveAssets,
} from "../src/state/asset-storage";
import type { KeyValueStorage } from "../src/state/persistence";

const UPLOAD_URL = "data:image/png;base64,UPLOAD";
const AI_URL = "data:image/svg+xml;charset=utf-8,AI";

class MemoryStorage implements KeyValueStorage {
  private readonly map = new Map<string, string>();

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }
}

class FullStorage implements KeyValueStorage {
  getItem(): string | null {
    return null;
  }

  setItem(): void {
    throw new Error("storage full");
  }

  removeItem(): void {
    // nothing to remove
  }
}

describe("saved asset guards", () => {
  it("accepts only upload and ai as saved sources", () => {
    expect(isSavedAssetSource("upload")).toBe(true);
    expect(isSavedAssetSource("ai")).toBe(true);
    expect(isSavedAssetSource("sample")).toBe(false);
    expect(isSavedAssetSource("glow")).toBe(false);
  });

  it("rejects entries without an artwork URL", () => {
    expect(normalizeSavedAsset({ name: "Kosong" })).toBeNull();
    expect(normalizeSavedAsset("nope")).toBeNull();
  });

  it("falls back to safe defaults for partial entries", () => {
    const asset = normalizeSavedAsset({ url: UPLOAD_URL });
    expect(asset).not.toBeNull();
    expect(asset?.name).toBe("Desain");
    expect(asset?.source).toBe("upload");
    expect(asset?.createdAt).toBe(0);
    expect(asset?.id.length).toBeGreaterThan(0);
  });

  it("keeps a stored id when it is present", () => {
    const asset = normalizeSavedAsset({
      id: "asset-fixed",
      url: UPLOAD_URL,
      name: "Logo",
      source: "ai",
      createdAt: 42,
    });
    expect(asset).toEqual({
      id: "asset-fixed",
      url: UPLOAD_URL,
      name: "Logo",
      source: "ai",
      createdAt: 42,
    });
  });
});

describe("asset library mutations", () => {
  it("keeps the newest entry first", () => {
    let library = emptyAssetLibrary();
    library = addAsset(library, { name: "Satu", image: UPLOAD_URL, source: "upload" });
    library = addAsset(library, { name: "Dua", image: AI_URL, source: "ai" });
    expect(library.assets.map((asset) => asset.name)).toEqual(["Dua", "Satu"]);
  });

  it("never duplicates an artwork URL", () => {
    let library = emptyAssetLibrary();
    library = addAsset(library, { name: "Satu", image: UPLOAD_URL, source: "upload" });
    const firstId = library.assets[0]?.id;
    library = addAsset(library, { name: "Dua", image: AI_URL, source: "ai" });
    library = addAsset(library, { name: "Satu baru", image: UPLOAD_URL, source: "upload" });
    expect(library.assets).toHaveLength(2);
    expect(library.assets[0]?.name).toBe("Satu baru");
    expect(library.assets[0]?.id).toBe(firstId);
  });

  it("ignores artwork without a URL", () => {
    const library = emptyAssetLibrary();
    const next = addAsset(library, { name: "Kosong", image: "", source: "upload" });
    expect(next).toBe(library);
  });

  it("removes an asset by id and ignores unknown ids", () => {
    let library = emptyAssetLibrary();
    library = addAsset(library, { name: "Satu", image: UPLOAD_URL, source: "upload" });
    const [asset] = library.assets;
    expect(asset).toBeDefined();

    expect(removeAsset(library, "asset-nope")).toBe(library);

    const next = removeAsset(library, asset!.id);
    expect(next.assets).toHaveLength(0);
    expect(next).not.toBe(library);
  });

  it("evicts the oldest entry when the budget is exceeded", () => {
    let library = emptyAssetLibrary();
    library = addAsset(library, {
      name: "Tua",
      image: `data:image/png;base64,${"A".repeat(ASSET_MAX_BYTES)}`,
      source: "upload",
    });
    library = addAsset(library, {
      name: "Baru",
      image: `data:image/png;base64,${"B".repeat(ASSET_MAX_BYTES)}`,
      source: "upload",
    });
    expect(library.assets.map((asset) => asset.name)).toEqual(["Baru"]);
  });
});

describe("library normalization", () => {
  it("drops invalid entries and repeated URLs", () => {
    const library = normalizeAssetLibrary({
      assets: [
        { id: "a", url: UPLOAD_URL, name: "Satu", source: "upload", createdAt: 1 },
        { id: "b", url: UPLOAD_URL, name: "Duplikat", source: "upload", createdAt: 2 },
        { id: "c", url: AI_URL, name: "Dua", source: "ai", createdAt: 3 },
        { name: "Tanpa URL" },
        "bukan objek",
      ],
    });
    expect(library.assets.map((asset) => asset.id)).toEqual(["a", "c"]);
    expect(library.version).toBe(1);
  });

  it("returns an empty library for unusable payloads", () => {
    expect(normalizeAssetLibrary(null)).toEqual(emptyAssetLibrary());
    expect(normalizeAssetLibrary({ assets: "bukan daftar" })).toEqual(
      emptyAssetLibrary(),
    );
  });
});

describe("draft backfill and placement stripping", () => {
  function configWithPlacements(): Config {
    let config = createConfig();
    config = addZoneLayer(config, "front", {
      url: UPLOAD_URL,
      name: "Logo",
      source: "upload",
    });
    config = addZoneLayer(config, "front", {
      url: "data:image/png;base64,PLASTISOL",
      name: "Teks",
      source: "upload",
    });
    config = addZoneLayer(config, "back", {
      url: AI_URL,
      name: "AI",
      source: "ai",
    });
    config = addZoneLayer(config, "left", {
      url: "/designs/Surya.png",
      name: "Surya",
      source: "sample",
    });
    return config;
  }

  it("rebuilds the library from uploads and ai only", () => {
    const assets = assetsFromConfig(configWithPlacements());
    expect(assets.map((asset) => asset.url)).toEqual([
      UPLOAD_URL,
      "data:image/png;base64,PLASTISOL",
      AI_URL,
    ]);
    expect(assets.every((asset) => asset.createdAt === 0)).toBe(true);
  });

  it("strips every layer that uses one artwork URL", () => {
    const config = stripAssetFromConfig(configWithPlacements(), UPLOAD_URL);
    const frontUrls = zoneLayers(config.designs.front).map((layer) => layer.url);
    expect(frontUrls).toEqual(["data:image/png;base64,PLASTISOL"]);
    expect(config.designs.back).toBeDefined();
  });

  it("clears a zone when its last layer is stripped", () => {
    const config = stripAssetFromConfig(configWithPlacements(), AI_URL);
    expect(config.designs.back).toBeUndefined();
    expect(config.designs.front).toBeDefined();
  });

  it("leaves a config untouched when nothing matches", () => {
    const config = configWithPlacements();
    expect(stripAssetFromConfig(config, "data:image/png;base64,LAIN")).toBe(config);
  });

  it("maps artwork URLs to the zones that place them", () => {
    let config = createConfig();
    config = addZoneLayer(config, "front", { url: UPLOAD_URL, name: "A", source: "upload" });
    config = addZoneLayer(config, "back", { url: UPLOAD_URL, name: "A", source: "upload" });
    const usage = assetUsage(config);
    expect([...(usage.get(UPLOAD_URL) ?? [])]).toEqual(["front", "back"]);
  });
});

describe("asset library storage", () => {
  it("round-trips the library through storage", () => {
    const storage = new MemoryStorage();
    let library = emptyAssetLibrary();
    library = addAsset(library, { name: "Satu", image: UPLOAD_URL, source: "upload" });

    expect(saveAssets(library, storage)).toEqual({ ok: true, error: null });

    const loaded = loadAssets(storage);
    expect(loaded.missing).toBe(false);
    expect(loaded.error).toBeNull();
    expect(loaded.library.assets).toHaveLength(1);
    expect(loaded.library.assets[0]).toEqual(library.assets[0]);
    expect(storage.getItem(ASSET_STORAGE_KEY)).toContain(UPLOAD_URL);
  });

  it("reports a missing key so the caller can seed", () => {
    const loaded = loadAssets(new MemoryStorage());
    expect(loaded.missing).toBe(true);
    expect(loaded.library.assets).toHaveLength(0);
  });

  it("ignores a payload from a newer schema", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      ASSET_STORAGE_KEY,
      JSON.stringify({ version: 99, assets: [{ id: "x", url: UPLOAD_URL }] }),
    );
    const loaded = loadAssets(storage);
    expect(loaded.library.assets).toHaveLength(0);
    expect(loaded.missing).toBe(false);
  });

  it("falls back to an empty library for broken JSON", () => {
    const storage = new MemoryStorage();
    storage.setItem(ASSET_STORAGE_KEY, "{bukan json");
    const loaded = loadAssets(storage);
    expect(loaded.library.assets).toHaveLength(0);
    expect(loaded.missing).toBe(false);
  });

  it("reports a quota failure instead of throwing", () => {
    expect(saveAssets(emptyAssetLibrary(), new FullStorage())).toEqual({
      ok: false,
      error: "quota",
    });
  });

  it("reports unavailable storage", () => {
    expect(saveAssets(emptyAssetLibrary(), null)).toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(loadAssets(null).error).toBe("unavailable");
  });
});