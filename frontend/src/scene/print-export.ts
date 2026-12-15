import { inkById, type InkId } from "../data/inks";
import { zoneById, zonesForProduct, type ZoneId } from "../data/zones";
import type { Config, PrintLayer } from "../state/config";
import { layerInkId, zoneLayers } from "../state/design";
import { dataUrlToBlob, resolveHighResArtwork } from "../state/highres-store";
import {
  calculatePhysicalPrintDimensions,
  printCenterUv,
  printSizeTierForDimensions,
  type PhysicalPrintDimensions,
  type PrintSizeTier,
} from "./print-placement";
import {
  getGarmentPanels,
  type GarmentPanels,
  type UvBounds,
  type UvPanel,
} from "./uv-panels";

/** Exact pixel conversion used by the production exporter. */
export const PX_PER_CM = 300 / 2.54;
export const PRINT_DPI = 300;

/** Conservative browser canvas limits; the actual DPI is recorded on export. */
export const MAX_PRINT_CANVAS_DIMENSION = 16_384;
export const MAX_PRINT_CANVAS_AREA = 64_000_000;

export interface DtfAlphaClampOptions {
  /** Remove semi-transparent pixels before a DTF layer is flattened. */
  readonly enabled: boolean;
  /** Pixels below this alpha become fully transparent. */
  readonly threshold: number;
}

export const DEFAULT_DTF_ALPHA_CLAMP: DtfAlphaClampOptions = {
  enabled: true,
  threshold: 0.85,
};

let activeDtfAlphaClamp = DEFAULT_DTF_ALPHA_CLAMP;

/** Configure the default DTF alpha clamp used by new exports. */
export function configureDtfAlphaClamp(
  options: Partial<DtfAlphaClampOptions>,
): DtfAlphaClampOptions {
  const threshold = Number.isFinite(options.threshold)
    ? Math.min(1, Math.max(0, options.threshold as number))
    : activeDtfAlphaClamp.threshold;
  activeDtfAlphaClamp = {
    enabled: options.enabled ?? activeDtfAlphaClamp.enabled,
    threshold,
  };
  return activeDtfAlphaClamp;
}

/** Read the current default DTF alpha clamp. */
export function getDtfAlphaClampOptions(): DtfAlphaClampOptions {
  return activeDtfAlphaClamp;
}

export interface ArtworkAlphaAnalysis {
  readonly width: number;
  readonly height: number;
  readonly pixelCount: number;
  readonly transparentPixels: number;
  readonly opaquePixels: number;
  readonly semiTransparentPixels: number;
  readonly lowOpacityPixels: number;
  readonly softEdgePixels: number;
  readonly lowOpacityRatio: number;
  readonly hasSemiTransparency: boolean;
  readonly hasSemiTransparentEdges: boolean;
  readonly hasLowOpacity: boolean;
  readonly hasSoftEdges: boolean;
  readonly hasHaloRisk: boolean;
  readonly error: string | null;
}

const EMPTY_ALPHA_ANALYSIS: ArtworkAlphaAnalysis = {
  width: 0,
  height: 0,
  pixelCount: 0,
  transparentPixels: 0,
  opaquePixels: 0,
  semiTransparentPixels: 0,
  lowOpacityPixels: 0,
  softEdgePixels: 0,
  lowOpacityRatio: 0,
  hasSemiTransparency: false,
  hasSemiTransparentEdges: false,
  hasLowOpacity: false,
  hasSoftEdges: false,
  hasHaloRisk: false,
  error: null,
};

/** Inspect raw RGBA pixels for soft, semi-transparent edges. */
export function analyzeAlphaPixels(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): ArtworkAlphaAnalysis {
  const pixelCount = Math.floor(pixels.length / 4);
  let transparentPixels = 0;
  let opaquePixels = 0;
  let semiTransparentPixels = 0;
  let lowOpacityPixels = 0;
  let softEdgePixels = 0;

  for (let index = 0; index < pixelCount; index += 1) {
    const alpha = pixels[index * 4 + 3] ?? 0;
    if (alpha === 0) {
      transparentPixels += 1;
      continue;
    }
    if (alpha === 255) {
      opaquePixels += 1;
      continue;
    }
    semiTransparentPixels += 1;
    if (alpha <= 216) {
      softEdgePixels += 1;
    }
    if (alpha >= 26 && alpha <= 77) {
      lowOpacityPixels += 1;
    }
  }

  return {
    width,
    height,
    pixelCount,
    transparentPixels,
    opaquePixels,
    semiTransparentPixels,
    lowOpacityPixels,
    softEdgePixels,
    lowOpacityRatio:
      pixelCount > 0 ? lowOpacityPixels / pixelCount : 0,
    hasSemiTransparency: semiTransparentPixels > 0,
    hasSemiTransparentEdges: semiTransparentPixels > 0,
    hasLowOpacity: lowOpacityPixels > 0,
    hasSoftEdges: softEdgePixels > 0,
    hasHaloRisk: softEdgePixels > 0 || lowOpacityPixels > 0,
    error: null,
  };
}

function artworkDimensions(image: HTMLImageElement | ImageBitmap): {
  readonly width: number;
  readonly height: number;
} {
  if (
    typeof HTMLImageElement !== "undefined" &&
    image instanceof HTMLImageElement
  ) {
    return {
      width: image.naturalWidth || image.width,
      height: image.naturalHeight || image.height,
    };
  }
  return { width: image.width, height: image.height };
}

/**
 * Detect soft alpha edges that can become white ink halos in DTF RIP
 * software. The analysis is read-only and never modifies the source image.
 */
export function analyzeArtworkAlpha(
  image: HTMLImageElement | ImageBitmap,
): ArtworkAlphaAnalysis {
  if (typeof document === "undefined") {
    return { ...EMPTY_ALPHA_ANALYSIS, error: "Canvas 2D tidak tersedia." };
  }
  const source = artworkDimensions(image);
  if (source.width <= 0 || source.height <= 0) {
    return { ...EMPTY_ALPHA_ANALYSIS, error: "Artwork tidak memiliki dimensi." };
  }

  // A bounded analysis keeps a very large upload responsive while preserving
  // edge alpha information well enough for the halo warning.
  const scale = Math.min(1, 1024 / Math.max(source.width, source.height));
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    return { ...EMPTY_ALPHA_ANALYSIS, error: "Canvas 2D tidak tersedia." };
  }
  try {
    context.clearRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height).data;
    return analyzeAlphaPixels(pixels, width, height);
  } catch (error) {
    return {
      ...EMPTY_ALPHA_ANALYSIS,
      width,
      height,
      error: error instanceof Error ? error.message : "Alpha tidak dapat dianalisis.",
    };
  }
}

/** Apply a binary alpha threshold to RGBA pixels in place. */
export function clampImageDataAlpha(
  pixels: Uint8ClampedArray,
  threshold: number,
): number {
  const safeThreshold = Math.min(1, Math.max(0, threshold));
  let changed = 0;
  for (let index = 0; index < pixels.length; index += 4) {
    const alpha = pixels[index + 3] ?? 0;
    const normalizedAlpha = alpha / 255;
    const clamped =
      alpha === 0 || normalizedAlpha < safeThreshold ? 0 : 255;
    if (clamped !== alpha) {
      changed += 1;
    }
    pixels[index + 3] = clamped;
  }
  return changed;
}

/** Alias used by print-export tests and production callers. */
export const applyAlphaThreshold = clampImageDataAlpha;

export interface PrintableZoneDimensions extends PhysicalPrintDimensions {
  readonly panel: UvPanel | null;
  readonly bounds: UvBounds;
}

const FALLBACK_BOUNDS: UvBounds = {
  uMin: 0,
  uMax: 1,
  vMin: 0,
  vMax: 1,
};

function fallbackZoneDimensions(zone: ZoneId): PhysicalPrintDimensions {
  if (zone === "left" || zone === "right") {
    return { widthCm: 12, heightCm: 20 };
  }
  if (zone === "hood") {
    return { widthCm: 30, heightCm: 20 };
  }
  return { widthCm: 30, heightCm: 40 };
}

/** Calculate the printable zone dimensions in centimetres from its UV panel. */
export function printableZoneDimensions(
  zone: ZoneId,
  panel: UvPanel | null,
): PrintableZoneDimensions {
  if (!panel || panel.uvPerMetre <= 0) {
    return {
      ...fallbackZoneDimensions(zone),
      panel: null,
      bounds: FALLBACK_BOUNDS,
    };
  }
  const uRange = Math.max(panel.bounds.uMax - panel.bounds.uMin, 1e-6);
  const vRange = Math.max(panel.bounds.vMax - panel.bounds.vMin, 1e-6);
  return {
    widthCm: (uRange / panel.uvPerMetre) * 100,
    heightCm: (vRange / panel.uvPerMetre) * 100,
    panel,
    bounds: panel.bounds,
  };
}

/** Convert centimetres to the exact 300 DPI pixel measurement. */
export function pixelsForCentimetres(centimetres: number): number {
  return centimetres * PX_PER_CM;
}

export interface CanvasSizeResult {
  readonly width: number;
  readonly height: number;
  readonly scale: number;
  readonly actualDpi: number;
}

export interface RotatedPrintExtents {
  /** Bounding width after rotation, in centimetres. */
  readonly widthCm: number;
  /** Bounding height after rotation, in centimetres. */
  readonly heightCm: number;
}

/**
 * Axis-aligned bounds of one rotated artwork rectangle. Production canvases
 * use these extents so a 45-degree logo is never clipped by its crop.
 */
export function calculateRotatedPrintExtents(
  dimensions: PhysicalPrintDimensions,
  rotationDegrees: number,
): RotatedPrintExtents {
  const angle = Number.isFinite(rotationDegrees)
    ? (rotationDegrees * Math.PI) / 180
    : 0;
  const cosine = Math.abs(Math.cos(angle));
  const sine = Math.abs(Math.sin(angle));
  const width = Math.max(0, dimensions.widthCm);
  const height = Math.max(0, dimensions.heightCm);
  return {
    widthCm: width * cosine + height * sine,
    heightCm: width * sine + height * cosine,
  };
}

/** Fit a requested 300 DPI canvas inside conservative browser limits. */
export function fitPrintCanvasSize(
  widthCm: number,
  heightCm: number,
  maxDimension = MAX_PRINT_CANVAS_DIMENSION,
  maxArea = MAX_PRINT_CANVAS_AREA,
): CanvasSizeResult {
  const requestedWidth = Math.max(1, Math.round(pixelsForCentimetres(widthCm)));
  const requestedHeight = Math.max(1, Math.round(pixelsForCentimetres(heightCm)));
  const dimensionScale = Math.min(
    1,
    maxDimension / requestedWidth,
    maxDimension / requestedHeight,
  );
  const areaScale = Math.min(
    1,
    Math.sqrt(maxArea / (requestedWidth * requestedHeight)),
  );
  const scale = Math.min(dimensionScale, areaScale);
  const width = Math.max(1, Math.round(requestedWidth * scale));
  const height = Math.max(1, Math.round(requestedHeight * scale));
  const actualDpi =
    (width + height) /
    2 /
    ((widthCm + heightCm) / 2 / 2.54);
  return { width, height, scale, actualDpi };
}

export interface PrintExportOptions {
  /** UV panels to use for exact physical zone bounds. */
  readonly panels?:
    | GarmentPanels
    | Partial<Record<ZoneId, UvPanel>>
    | null;
  /** Override the active DTF alpha clamp for this export. */
  readonly alphaClamp?: Partial<DtfAlphaClampOptions>;
  readonly maxCanvasDimension?: number;
  readonly maxCanvasArea?: number;
}

export interface ExportedPrintAsset {
  readonly zoneId: ZoneId;
  readonly zoneLabel: string;
  readonly filename: string;
  readonly blob: Blob;
  readonly dataUrl: string;
  /** Temporary preview URL; callers should revoke it when it is no longer needed. */
  readonly objectUrl: string | null;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly artworkWidthCm: number;
  readonly artworkHeightCm: number;
  readonly requestedDpi: number;
  readonly actualDpi: number;
  readonly printSizeTier: PrintSizeTier;
}

export interface PrintExportResult {
  readonly front?: ExportedPrintAsset;
  readonly back?: ExportedPrintAsset;
  readonly left?: ExportedPrintAsset;
  readonly right?: ExportedPrintAsset;
  readonly hood?: ExportedPrintAsset;
  readonly assets: readonly ExportedPrintAsset[];
  readonly byZone: Readonly<Partial<Record<ZoneId, ExportedPrintAsset>>>;
}

function panelFromOptions(
  options: PrintExportOptions,
  productId: Config["productId"],
  zone: ZoneId,
): UvPanel | null {
  const supplied = options.panels;
  if (supplied) {
    if ("panels" in supplied) {
      return supplied.panels[zone] ?? null;
    }
    return supplied[zone] ?? null;
  }
  return getGarmentPanels(productId)?.panels[zone] ?? null;
}

function imageAspect(image: HTMLImageElement | ImageBitmap): number {
  const dimensions = artworkDimensions(image);
  return dimensions.height > 0
    ? dimensions.width / dimensions.height
    : 1;
}

function isImageBitmap(
  image: HTMLImageElement | ImageBitmap,
): image is ImageBitmap {
  return typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap;
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  if (typeof canvas.toBlob === "function") {
    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("PNG export gagal dibuat."));
        }
      }, "image/png");
    });
  }
  return dataUrlToBlob(canvas.toDataURL("image/png"));
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  if (typeof document === "undefined") {
    throw new Error("Canvas 2D tidak tersedia.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function clampCanvasImage(
  image: HTMLImageElement | ImageBitmap,
  width: number,
  height: number,
  threshold: number,
): HTMLCanvasElement {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    throw new Error("Canvas 2D tidak tersedia.");
  }
  context.clearRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  const imageData = context.getImageData(0, 0, width, height);
  clampImageDataAlpha(imageData.data, threshold);
  context.putImageData(imageData, 0, 0);
  return canvas;
}

async function drawPrintLayer(
  target: CanvasRenderingContext2D,
  image: HTMLImageElement | ImageBitmap,
  inkId: InkId,
  centerX: number,
  centerY: number,
  width: number,
  height: number,
  rotationDegrees: number,
  clampOptions: DtfAlphaClampOptions,
): Promise<void> {
  target.save();
  target.translate(centerX, centerY);
  target.rotate((rotationDegrees * Math.PI) / 180);
  if (inkId === "dtf" && clampOptions.enabled) {
    const clamped = clampCanvasImage(
      image,
      Math.max(1, Math.ceil(width)),
      Math.max(1, Math.ceil(height)),
      clampOptions.threshold,
    );
    target.drawImage(clamped, -width / 2, -height / 2, width, height);
  } else {
    target.drawImage(image, -width / 2, -height / 2, width, height);
  }
  target.restore();
}

/** Export one active zone as a transparent 300 DPI PNG. */
export async function exportZonePrintAsset(
  config: Config,
  zone: ZoneId,
  options: PrintExportOptions = {},
): Promise<ExportedPrintAsset | null> {
  const design = config.designs[zone];
  const layers = zoneLayers(design).filter((layer) => layer.url.length > 0);
  if (!design || layers.length === 0) {
    return null;
  }

  const panel = panelFromOptions(options, config.productId, zone);
  const printable = printableZoneDimensions(zone, panel);
  const bounds = printable.bounds;
  const uRange = Math.max(bounds.uMax - bounds.uMin, 1e-6);
  const vRange = Math.max(bounds.vMax - bounds.vMin, 1e-6);
  const anchor = panel?.anchor ?? { u: 0.5, v: 0.5 };
  const resolved: Array<{
    readonly layer: PrintLayer;
    readonly image: HTMLImageElement | ImageBitmap;
    readonly physical: PhysicalPrintDimensions;
    readonly centerXcm: number;
    readonly centerYcm: number;
  }> = [];
  let leftCm = Number.POSITIVE_INFINITY;
  let rightCm = Number.NEGATIVE_INFINITY;
  let topCm = Number.POSITIVE_INFINITY;
  let bottomCm = Number.NEGATIVE_INFINITY;
  let largestArtwork: PhysicalPrintDimensions = {
    widthCm: 0,
    heightCm: 0,
  };

  try {
    for (const layer of layers) {
      const image = await resolveHighResArtwork(layer);
      const aspect = imageAspect(image);
      const physical = calculatePhysicalPrintDimensions(
        zone,
        layer.scale,
        aspect,
      );
      if (
        Math.max(physical.widthCm, physical.heightCm) >
        Math.max(largestArtwork.widthCm, largestArtwork.heightCm)
      ) {
        largestArtwork = physical;
      }

      // Export coordinates are deliberately un-mirrored. A back print must
      // read left-to-right for DTF transfer film and heat-press placement.
      const center = printCenterUv(
        bounds,
        layer.x,
        layer.y,
        false,
        anchor,
      );
      const centerXcm =
        ((center.u - bounds.uMin) / uRange) * printable.widthCm;
      const centerYcm =
        ((center.v - bounds.vMin) / vRange) * printable.heightCm;
      resolved.push({ layer, image, physical, centerXcm, centerYcm });
      const extents = calculateRotatedPrintExtents(physical, layer.rotation);
      leftCm = Math.min(leftCm, centerXcm - extents.widthCm / 2);
      rightCm = Math.max(rightCm, centerXcm + extents.widthCm / 2);
      topCm = Math.min(topCm, centerYcm - extents.heightCm / 2);
      bottomCm = Math.max(bottomCm, centerYcm + extents.heightCm / 2);
    }

    const widthCm = Math.max(0.01, rightCm - leftCm);
    const heightCm = Math.max(0.01, bottomCm - topCm);
    const canvasSize = fitPrintCanvasSize(
      widthCm,
      heightCm,
      options.maxCanvasDimension ?? MAX_PRINT_CANVAS_DIMENSION,
      options.maxCanvasArea ?? MAX_PRINT_CANVAS_AREA,
    );
    const canvas = createCanvas(canvasSize.width, canvasSize.height);
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas 2D tidak tersedia.");
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";

    const clampOptions: DtfAlphaClampOptions = {
      enabled:
        options.alphaClamp?.enabled ?? activeDtfAlphaClamp.enabled,
      threshold:
        options.alphaClamp?.threshold ?? activeDtfAlphaClamp.threshold,
    };

    for (const plan of resolved) {
      const centerX =
        ((plan.centerXcm - leftCm) / widthCm) * canvas.width;
      const centerY =
        ((plan.centerYcm - topCm) / heightCm) * canvas.height;
      const width =
        plan.physical.widthCm * PX_PER_CM * canvasSize.scale;
      const height =
        plan.physical.heightCm * PX_PER_CM * canvasSize.scale;
      await drawPrintLayer(
        context,
        plan.image,
        layerInkId(plan.layer, design),
        centerX,
        centerY,
        width,
        height,
        plan.layer.rotation,
        clampOptions,
      );
    }

    const dataUrl = canvas.toDataURL("image/png");
    const blob = await canvasToBlob(canvas);
    let objectUrl: string | null = null;
    try {
      if (typeof URL.createObjectURL === "function") {
        objectUrl = URL.createObjectURL(blob);
      }
    } catch {
      objectUrl = null;
    }
    const tier = printSizeTierForDimensions({ widthCm, heightCm });
    return {
      zoneId: zone,
      zoneLabel: zoneById(zone).label,
      filename: `${zone}-print.png`,
      blob,
      dataUrl,
      objectUrl,
      widthPx: canvas.width,
      heightPx: canvas.height,
      widthCm,
      heightCm,
      artworkWidthCm: largestArtwork.widthCm,
      artworkHeightCm: largestArtwork.heightCm,
      requestedDpi: PRINT_DPI,
      actualDpi: canvasSize.actualDpi,
      printSizeTier: tier,
    };
  } finally {
    for (const plan of resolved) {
      if (isImageBitmap(plan.image)) {
        plan.image.close();
      }
    }
  }
}

/**
 * Export every active zone. Untouched zones are omitted, and every returned
 * PNG has a transparent background with no garment, wireframe, or guide marks.
 */
export async function exportPrintAssets(
  config: Config,
  options: PrintExportOptions = {},
): Promise<PrintExportResult> {
  const assets: ExportedPrintAsset[] = [];
  const byZone: Partial<Record<ZoneId, ExportedPrintAsset>> = {};
  for (const zone of zonesForProduct(config.productId)) {
    const asset = await exportZonePrintAsset(config, zone.id, options);
    if (!asset) {
      continue;
    }
    assets.push(asset);
    byZone[zone.id] = asset;
  }
  return { ...byZone, assets, byZone };
}

/** Alias that reads naturally in workshop handoff code. */
export const exportPrints = exportPrintAssets;
/** Alias for callers that name the output by zone. */
export const exportZonePrintAssets = exportPrintAssets;

/** Return only the zone-keyed export map. */
export async function exportPrintAssetMap(
  config: Config,
  options: PrintExportOptions = {},
): Promise<Readonly<Partial<Record<ZoneId, ExportedPrintAsset>>>> {
  return (await exportPrintAssets(config, options)).byZone;
}

/** Read the printable ink labels for one zone. */
export function inkMethodsForZone(
  config: Config,
  zone: ZoneId,
): readonly string[] {
  const design = config.designs[zone];
  if (!design) {
    return [];
  }
  const methods = new Set<InkId>();
  for (const layer of zoneLayers(design)) {
    if (layer.url.length > 0) {
      methods.add(layerInkId(layer, design));
    }
  }
  return [...methods].map((inkId) => inkById(inkId).label);
}
