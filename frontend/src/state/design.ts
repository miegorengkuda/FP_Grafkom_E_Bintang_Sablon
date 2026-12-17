import {
  isZoneForProduct,
  zonesForProduct,
  type InkId,
  type ZoneId,
} from "../data";
import {
  DEFAULT_INK_ID,
  designIdForZone,
  normalizeDesignPlacement,
  normalizePrintLayer,
  normalizePrintLayers,
  type Config,
  type DesignPlacement,
  type DesignSource,
  type PrintLayer,
} from "./config";

export type { PrintLayer };
export { normalizePrintLayer, normalizePrintLayers };

/** Artwork picked by the customer for one print zone. */
export interface DesignInput {
  readonly image: string;
  readonly name: string;
  readonly source: DesignSource;
  /** Ink used for a brand new design. Existing ink is kept on replacement. */
  readonly inkId?: InkId;
}

/** A layer supplied by a caller before it is normalized into the state. */
export interface PrintLayerInput {
  readonly id?: string;
  /** Artwork URL. `image` is accepted as a legacy alias. */
  readonly url?: string;
  readonly image?: string;
  readonly name?: string;
  readonly x?: number;
  readonly y?: number;
  readonly scale?: number;
  readonly rotation?: number;
  /** Zone metadata used when the zone does not exist yet. */
  readonly source?: DesignSource;
  readonly inkId?: InkId;
}

export interface DesignOverrides {
  readonly x?: number;
  readonly y?: number;
  readonly scale?: number;
  readonly rotation?: number;
  readonly inkId?: InkId;
}

/** A patch applied to one layer. */
export type PrintLayerPatch = Partial<{
  readonly id: string;
  readonly url: string;
  readonly image: string;
  readonly name: string;
  readonly inkId: InkId;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly rotation: number;
}>;

/** Effective ink id of one layer, falling back to the zone ink and default. */
export function layerInkId(
  layer: Pick<PrintLayer, "inkId">,
  design?: Pick<DesignPlacement, "inkId">,
): InkId {
  return layer.inkId ?? design?.inkId ?? DEFAULT_INK_ID;
}

/** Direction in the back-to-front layer stack. */
export type LayerOrder = "forward" | "backward";

/** Small offset used when a new layer is added to an existing zone. */
export const LAYER_OFFSET = 0.08;

/**
 * Return the ordered layers of a zone.
 *
 * `layers` is the canonical representation. The fallback keeps hand-built
 * legacy objects usable by older callers and by code that has not been
 * normalized yet.
 */
export function zoneLayers(
  design: DesignPlacement | undefined,
): readonly PrintLayer[] {
  if (!design) {
    return [];
  }
  if (design.layers) {
    return design.layers;
  }
  return [
    {
      id: design.id ?? "legacy-layer",
      url: design.image ?? "",
      name: design.name ?? "Desain",
      x: design.x ?? 0,
      y: design.y ?? 0,
      scale: design.scale ?? 1,
      rotation: design.rotation ?? 0,
    },
  ];
}

/**
 * Read a zone's layers while accepting both the new array shape and the old
 * single-artwork object. This is intentionally small so it can be used at
 * every persistence boundary without introducing a schema dependency.
 */
export function migrateLegacyZoneLayers(
  zone: ZoneId,
  raw: unknown,
): readonly PrintLayer[] {
  return normalizePrintLayers(zone, raw);
}

/** Alias with a shorter name for callers that already know the zone shape. */
export const migrateZoneLayers = migrateLegacyZoneLayers;
/** Alias for callers that refer to a legacy zone object as a design. */
export const migrateLegacyDesignLayers = migrateLegacyZoneLayers;

/** Create a unique id for a newly added layer. */
export function createPrintLayerId(zone: ZoneId): string {
  try {
    return `layer-${zone}-${globalThis.crypto.randomUUID()}`;
  } catch {
    return `layer-${zone}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

function layerInputUrl(input: PrintLayerInput): string {
  return input.url ?? input.image ?? "";
}

function layerInputName(input: PrintLayerInput): string {
  return input.name && input.name.length > 0 ? input.name : "Desain";
}

function designWithLayers(
  config: Config,
  zone: ZoneId,
  layers: readonly PrintLayer[],
  source: DesignSource,
  inkId: InkId,
  id: string,
): Config {
  const placement = normalizeDesignPlacement(
    zone,
    {
      id,
      source,
      inkId,
      layers,
    },
    { interactive: true },
  );
  if (!placement) {
    return config;
  }
  return {
    ...config,
    designs: { ...config.designs, [zone]: placement },
  };
}

/**
 * Append a new decal layer to a zone.
 *
 * The layer is appended at the front of the stack (the end of the array),
 * while a small offset keeps it visible when it is placed over an existing
 * artwork.
 */
export function addZoneLayer(
  config: Config,
  zone: ZoneId,
  input: PrintLayerInput,
  overrides: DesignOverrides = {},
): Config {
  if (!isZoneForProduct(zone, config.productId)) {
    return config;
  }
  const previous = config.designs[zone];
  const previousLayers = zoneLayers(previous);
  const last = previousLayers[previousLayers.length - 1];
  const baseX = input.x ?? overrides.x ?? last?.x ?? 0;
  const baseY = input.y ?? overrides.y ?? last?.y ?? 0;
  const x = previousLayers.length > 0 ? baseX + LAYER_OFFSET : baseX;
  const y = previousLayers.length > 0 ? baseY + LAYER_OFFSET : baseY;
  const layerInk = input.inkId ?? overrides.inkId ?? DEFAULT_INK_ID;
  const layer = normalizePrintLayer(
    zone,
    {
      id: input.id ?? createPrintLayerId(zone),
      url: layerInputUrl(input),
      name: layerInputName(input),
      inkId: layerInk,
      x,
      y,
      scale: input.scale ?? overrides.scale ?? 1,
      rotation: input.rotation ?? overrides.rotation ?? 0,
    },
    { interactive: true },
  );
  if (!layer) {
    return config;
  }
  const preservedPrevious = previousLayers.map((entry) =>
    entry.inkId ? entry : { ...entry, inkId: previous?.inkId ?? DEFAULT_INK_ID },
  );
  const nextLayers = [...preservedPrevious, layer];
  return designWithLayers(
    config,
    zone,
    nextLayers,
    previous?.source ?? input.source ?? "sample",
    previous?.inkId ?? layerInk,
    previous?.id ?? designIdForZone(zone),
  );
}

/** Change part of one layer without affecting the other layers in its zone. */
export function updateZoneLayer(
  config: Config,
  zone: ZoneId,
  layerId: string,
  patch: PrintLayerPatch,
): Config {
  if (!isZoneForProduct(zone, config.productId)) {
    return config;
  }
  const current = config.designs[zone];
  if (!current) {
    return config;
  }
  const layers = zoneLayers(current);
  const index = layers.findIndex((layer) => layer.id === layerId);
  const layer = layers[index];
  if (index === -1 || !layer) {
    return config;
  }
  const raw = {
    ...layer,
    ...patch,
    url:
      patch.url ?? (patch.image !== undefined ? patch.image : layer.url),
  };
  const nextLayer = normalizePrintLayer(zone, raw, { interactive: true });
  if (!nextLayer) {
    return config;
  }
  const nextLayers = layers.map((entry, position) => {
    if (position === index) {
      return nextLayer;
    }
    if (patch.inkId !== undefined && !entry.inkId) {
      return { ...entry, inkId: current.inkId ?? DEFAULT_INK_ID };
    }
    return entry;
  });
  const firstInk = nextLayers[0]
    ? layerInkId(nextLayers[0], current)
    : (current.inkId ?? DEFAULT_INK_ID);
  return designWithLayers(
    config,
    zone,
    nextLayers,
    current.source ?? "sample",
    firstInk,
    current.id ?? designIdForZone(zone),
  );
}

/** Remove one layer from a zone. The zone itself is removed when it is empty. */
export function removeZoneLayer(
  config: Config,
  zone: ZoneId,
  layerId: string,
): Config {
  if (!isZoneForProduct(zone, config.productId)) {
    return config;
  }
  const current = config.designs[zone];
  if (!current) {
    return config;
  }
  const layers = zoneLayers(current);
  if (!layers.some((layer) => layer.id === layerId)) {
    return config;
  }
  const index = layers.findIndex((layer) => layer.id === layerId);
  const nextLayers = [...layers];
  nextLayers.splice(index, 1);
  if (nextLayers.length === 0) {
    return clearZoneLayers(config, zone);
  }
  const firstInk = nextLayers[0]
    ? layerInkId(nextLayers[0], current)
    : (current.inkId ?? DEFAULT_INK_ID);
  return designWithLayers(
    config,
    zone,
    nextLayers,
    current.source ?? "sample",
    firstInk,
    current.id ?? designIdForZone(zone),
  );
}

/**
 * Move a layer one step through the back-to-front stack.
 * `forward` moves toward the front (the end of the array).
 */
export function reorderZoneLayer(
  config: Config,
  zone: ZoneId,
  layerId: string,
  order: LayerOrder,
): Config {
  if (!isZoneForProduct(zone, config.productId)) {
    return config;
  }
  const current = config.designs[zone];
  if (!current) {
    return config;
  }
  const layers = zoneLayers(current).map((entry) =>
    entry.inkId ? entry : { ...entry, inkId: current.inkId ?? DEFAULT_INK_ID },
  );
  const index = layers.findIndex((layer) => layer.id === layerId);
  const layer = layers[index];
  if (index === -1 || !layer) {
    return config;
  }
  const target = order === "forward" ? index + 1 : index - 1;
  if (target < 0 || target >= layers.length) {
    return config;
  }
  layers.splice(index, 1);
  layers.splice(target, 0, layer);
  const firstInk = layers[0]
    ? layerInkId(layers[0], current)
    : (current.inkId ?? DEFAULT_INK_ID);
  return designWithLayers(
    config,
    zone,
    layers,
    current.source ?? "sample",
    firstInk,
    current.id ?? designIdForZone(zone),
  );
}

/** Remove every layer from one zone. */
export function clearZoneLayers(config: Config, zone: ZoneId): Config {
  if (!config.designs[zone]) {
    return config;
  }
  const designs = { ...config.designs };
  delete designs[zone];
  return { ...config, designs };
}

/**
 * Put artwork into a zone. This legacy helper replaces the zone's artwork;
 * new UI actions should use `addZoneLayer` to append a second decal.
 */
export function placeDesign(
  config: Config,
  zone: ZoneId,
  input: DesignInput,
  overrides: DesignOverrides = {},
): Config {
  if (!isZoneForProduct(zone, config.productId)) {
    return config;
  }
  const previous = config.designs[zone];
  const previousLayer = zoneLayers(previous)[0];
  const placement = normalizeDesignPlacement(
    zone,
    {
      id: designIdForZone(zone),
      name: input.name,
      image: input.image,
      source: input.source,
      inkId: overrides.inkId ?? input.inkId ?? previous?.inkId ?? DEFAULT_INK_ID,
      x: overrides.x ?? previousLayer?.x ?? 0,
      y: overrides.y ?? previousLayer?.y ?? 0,
      scale: overrides.scale ?? previousLayer?.scale ?? 1,
      rotation: overrides.rotation ?? previousLayer?.rotation ?? 0,
    },
    { interactive: true },
  );
  if (!placement) {
    return config;
  }
  return {
    ...config,
    designs: { ...config.designs, [zone]: placement },
  };
}

/** Change part of an existing placement. Live edits stay unbounded. */
export function patchDesign(
  config: Config,
  zone: ZoneId,
  patch: Partial<DesignPlacement>,
): Config {
  if (!isZoneForProduct(zone, config.productId)) {
    return config;
  }
  const current = config.designs[zone];
  if (!current) {
    return config;
  }
  const layers = [...zoneLayers(current)];
  const first = layers[0];
  if (first) {
    const nextLayer = normalizePrintLayer(
      zone,
      {
        ...first,
        ...(patch.image !== undefined ? { url: patch.image } : {}),
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.inkId !== undefined ? { inkId: patch.inkId } : {}),
        ...(patch.x !== undefined ? { x: patch.x } : {}),
        ...(patch.y !== undefined ? { y: patch.y } : {}),
        ...(patch.scale !== undefined ? { scale: patch.scale } : {}),
        ...(patch.rotation !== undefined ? { rotation: patch.rotation } : {}),
      },
      { interactive: true },
    );
    if (nextLayer) {
      layers[0] = nextLayer;
    }
  }
  const placement = normalizeDesignPlacement(
    zone,
    {
      ...current,
      ...patch,
      layers,
    },
    { interactive: true },
  );
  if (!placement) {
    return config;
  }
  return {
    ...config,
    designs: { ...config.designs, [zone]: placement },
  };
}

/** Remove the design of one zone. */
export function removeDesign(config: Config, zone: ZoneId): Config {
  return clearZoneLayers(config, zone);
}

/** Zones that currently carry a design. */
export function printedZones(config: Config): readonly ZoneId[] {
  return zonesForProduct(config.productId)
    .map((zone) => zone.id)
    .filter((zone) =>
      zoneLayers(config.designs[zone]).some((layer) => layer.url.length > 0),
    );
}

/** True when any placed decal layer uses glow ink. */
export function hasGlowInk(config: Config): boolean {
  return zonesForProduct(config.productId).some((zone) => {
    const design = config.designs[zone.id];
    if (!design) {
      return false;
    }
    const layers = zoneLayers(design);
    if (layers.length === 0) {
      return design.inkId === "glow";
    }
    return layers.some(
      (layer) => layer.url.length > 0 && layerInkId(layer, design) === "glow",
    );
  });
}

/**
 * Designs that can be rendered. A draft stripped after a quota error keeps its
 * placements but loses the artwork; those must not reach the texture loader.
 */
export function renderableDesigns(
  config: Config,
): Partial<Record<ZoneId, DesignPlacement>> {
  const designs: Partial<Record<ZoneId, DesignPlacement>> = {};
  for (const zone of zonesForProduct(config.productId)) {
    const design = config.designs[zone.id];
    if (!design) {
      continue;
    }
    const layers = zoneLayers(design).filter((layer) => layer.url.length > 0);
    if (layers.length === 0) {
      continue;
    }
    const renderable = normalizeDesignPlacement(
      zone.id,
      {
        ...design,
        layers,
      },
      { interactive: true },
    );
    if (renderable) {
      designs[zone.id] = renderable;
    }
  }
  return designs;
}
