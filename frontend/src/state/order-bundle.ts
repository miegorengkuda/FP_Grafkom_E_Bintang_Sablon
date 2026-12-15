import {
  colorById,
  fabricById,
  inkById,
  productById,
  sizeById,
  type InkId,
  type SizeId,
  type ZoneId,
} from "../data";
import { zoneById } from "../data/zones";
import type { PrintSizeTier } from "../scene/print-placement";
import type { Cart, CartItem, Config } from "./config";
import { layerInkId, zoneLayers } from "./design";
import { getHighResArtwork } from "./highres-store";
import type { OrderReceipt } from "./checkout";

export const ORDER_BUNDLE_VERSION = 1;

export type OrderBundleStatus =
  | "pending_payment"
  | "paid_ready_for_production";

export type OrderAssetKind =
  | "print"
  | "mockup"
  | "raw_upload"
  | "order_spec"
  | "workshop_summary";

export interface OrderCustomerDetails {
  readonly name: string;
  readonly email: string;
  readonly address: string;
}

export interface OrderShippingDetails {
  readonly methodId: string;
  readonly label: string;
  readonly fee: number;
}

export type SizeBreakdown = Readonly<Record<SizeId, number>>;

export interface GarmentOrderSpecs {
  readonly productId: Config["productId"];
  readonly productLabel: string;
  readonly colorId: Config["colorId"];
  readonly colorLabel: string;
  readonly colorHex: string;
  readonly fabricId: Config["fabricId"];
  readonly fabricLabel: string;
  readonly sizeBreakdown: SizeBreakdown;
}

export interface PrintOrderSpec {
  readonly zoneId: ZoneId;
  readonly zoneLabel: string;
  readonly inkIds: readonly InkId[];
  readonly inkMethods: readonly string[];
  readonly printSizeTier: PrintSizeTier;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly requestedDpi: number;
  readonly actualDpi: number;
  readonly assetFilename: string;
}

export interface OrderAssetDescriptor {
  readonly filename: string;
  readonly path: string;
  readonly kind: OrderAssetKind;
  readonly mimeType: string;
  readonly sizeBytes?: number;
}

export interface OrderBundle {
  readonly version: number;
  readonly orderId: string;
  readonly designId: string;
  readonly createdAt: string;
  readonly status: OrderBundleStatus;
  readonly customer: OrderCustomerDetails;
  readonly shipping: OrderShippingDetails;
  readonly garment: GarmentOrderSpecs;
  readonly printSpecs: readonly PrintOrderSpec[];
  readonly assets: readonly OrderAssetDescriptor[];
  /** Commercial snapshot kept with the bundle for reload-safe receipts. */
  readonly receipt: OrderReceipt;
}

export interface OrderArtifact {
  readonly path: string;
  readonly blob: Blob;
  readonly mimeType: string;
}

function fileExtension(mimeType: string): string {
  switch (mimeType.toLowerCase()) {
    case "image/png":
      return "png";
    case "image/jpeg":
    case "image/jpg":
      return "jpg";
    case "image/webp":
      return "webp";
    case "image/svg+xml":
      return "svg";
    default:
      return "bin";
  }
}

/**
 * Collect the original user uploads for a design. The high-resolution store
 * keeps these bytes outside localStorage, so they are included only when the
 * customer explicitly requests the raw backup.
 */
export async function collectRawUploadArtifacts(
  config: Config,
  designId: string,
  include = true,
): Promise<readonly OrderArtifact[]> {
  if (!include) {
    return [];
  }
  const artifacts: OrderArtifact[] = [];
  for (const zone of Object.keys(config.designs) as ZoneId[]) {
    const design = config.designs[zone];
    if (!design || design.source !== "upload") {
      continue;
    }
    const layers = zoneLayers(design);
    for (let index = 0; index < layers.length; index += 1) {
      const layer = layers[index];
      if (!layer) {
        continue;
      }
      const blob = await getHighResArtwork(layer);
      if (!blob) {
        continue;
      }
      const extension = fileExtension(blob.type);
      const filename = `raw-${zone}-${index + 1}.${extension}`;
      artifacts.push({
        path: bundleAssetPath(designId, filename),
        blob,
        mimeType: blob.type || "application/octet-stream",
      });
    }
  }
  return artifacts;
}

/** A zeroed breakdown across every frozen garment size. */
export function emptySizeBreakdown(): SizeBreakdown {
  return {
    S: 0,
    M: 0,
    L: 0,
    XL: 0,
    XXL: 0,
  };
}

/** Aggregate quantities by size for the supplied cart lines. */
export function aggregateSizeBreakdown(
  items: readonly CartItem[],
): SizeBreakdown {
  const breakdown = { ...emptySizeBreakdown() };
  for (const item of items) {
    breakdown[item.config.sizeId] += item.config.quantity;
  }
  return breakdown;
}

/** Aggregate quantities by size for a plain list of configs. */
export function aggregateConfigSizeBreakdown(
  configs: readonly Config[],
): SizeBreakdown {
  return aggregateSizeBreakdown(
    configs.map((config, index) => ({
      id: `config-${index}`,
      version: 2,
      config,
      thumbnail: null,
    })),
  );
}

export interface CartDesignGroup {
  readonly designId: string;
  readonly representative: CartItem;
  readonly items: readonly CartItem[];
  readonly sizeBreakdown: SizeBreakdown;
  readonly quantity: number;
}

function designSignature(config: Config): string {
  const designs = Object.entries(config.designs)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([zone, design]) => ({
      zone,
      layers: zoneLayers(design).map((layer) => ({
        url: layer.url,
        inkId: layer.inkId ?? null,
        x: layer.x,
        y: layer.y,
        scale: layer.scale,
        rotation: layer.rotation,
      })),
    }));
  return JSON.stringify({
    productId: config.productId,
    colorId: config.colorId,
    fabricId: config.fabricId,
    designs,
  });
}

/**
 * Group identical designs across sizes. This keeps one production spec while
 * still recording the complete S/M/L/XL/XXL quantity breakdown.
 */
export function groupCartByDesign(cart: Cart): readonly CartDesignGroup[] {
  const groups = new Map<string, CartItem[]>();
  for (const item of cart) {
    const signature = designSignature(item.config);
    const existing = groups.get(signature);
    if (existing) {
      existing.push(item);
    } else {
      groups.set(signature, [item]);
    }
  }
  return [...groups.values()].map((items) => {
    const representative = items[0];
    if (!representative) {
      throw new Error("Kelompok desain kosong.");
    }
    return {
      designId: representative.id,
      representative,
      items,
      sizeBreakdown: aggregateSizeBreakdown(items),
      quantity: items.reduce(
        (total, item) => total + item.config.quantity,
        0,
      ),
    };
  });
}

export interface PrintableAssetSummary {
  readonly zoneId: ZoneId;
  readonly filename: string;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly requestedDpi: number;
  readonly actualDpi: number;
  readonly printSizeTier: PrintSizeTier;
}

/** Build one printable production spec for every active zone. */
export function printSpecsFromAssets(
  config: Config,
  assets: readonly PrintableAssetSummary[],
): readonly PrintOrderSpec[] {
  return assets.map((asset) => {
    const design = config.designs[asset.zoneId];
    const inks = new Set<InkId>();
    if (design) {
      for (const layer of zoneLayers(design)) {
        if (layer.url.length > 0) {
          inks.add(layerInkId(layer, design));
        }
      }
    }
    return {
      zoneId: asset.zoneId,
      zoneLabel: zoneById(asset.zoneId).label,
      inkIds: [...inks],
      inkMethods: [...inks].map((inkId) => inkById(inkId).label),
      printSizeTier: asset.printSizeTier,
      widthCm: asset.widthCm,
      heightCm: asset.heightCm,
      widthPx: asset.widthPx,
      heightPx: asset.heightPx,
      requestedDpi: asset.requestedDpi,
      actualDpi: asset.actualDpi,
      assetFilename: asset.filename,
    };
  });
}

/** Logical path used for every artifact of one design. */
export function bundleAssetPath(
  designId: string,
  filename: string,
): string {
  return `orders/${designId}/${filename}`;
}

export interface CreateOrderBundleInput {
  readonly orderId: string;
  readonly designId: string;
  readonly createdAt?: string;
  readonly status?: OrderBundleStatus;
  readonly customer: OrderCustomerDetails;
  readonly shipping: OrderShippingDetails;
  readonly config: Config;
  readonly sizeBreakdown?: SizeBreakdown;
  readonly printSpecs: readonly PrintOrderSpec[];
  readonly assets: readonly OrderAssetDescriptor[];
  readonly receipt: OrderReceipt;
}

/** Create the immutable production record for one design. */
export function createOrderBundle(
  input: CreateOrderBundleInput,
): OrderBundle {
  const product = productById(input.config.productId);
  const color = colorById(input.config.colorId);
  const fabric = fabricById(input.config.fabricId);
  return {
    version: ORDER_BUNDLE_VERSION,
    orderId: input.orderId,
    designId: input.designId,
    createdAt: input.createdAt ?? new Date().toISOString(),
    status: input.status ?? "pending_payment",
    customer: input.customer,
    shipping: input.shipping,
    garment: {
      productId: product.id,
      productLabel: product.label,
      colorId: color.id,
      colorLabel: color.label,
      colorHex: color.hex,
      fabricId: fabric.id,
      fabricLabel: fabric.label,
      sizeBreakdown:
        input.sizeBreakdown ?? aggregateConfigSizeBreakdown([input.config]),
    },
    printSpecs: input.printSpecs,
    assets: input.assets,
    receipt: input.receipt,
  };
}

/** Mark a bundle as paid and ready for workshop production. */
export function markOrderBundlePaid(bundle: OrderBundle): OrderBundle {
  if (bundle.status === "paid_ready_for_production") {
    return bundle;
  }
  return { ...bundle, status: "paid_ready_for_production" };
}

/** Pretty JSON used by the downloadable order-spec.json file. */
export function serializeOrderBundle(bundle: OrderBundle): string {
  return `${JSON.stringify(bundle, null, 2)}\n`;
}

function sizeBreakdownText(breakdown: SizeBreakdown): string {
  return (["S", "M", "L", "XL", "XXL"] as const)
    .map((size) => `${size}: ${breakdown[size]}`)
    .join(" · ");
}

/** Readable Markdown handoff for the print workshop. */
export function createWorkshopSummary(bundle: OrderBundle): string {
  const lines = [
    `# Workshop Handoff — ${bundle.orderId}`,
    "",
    `Status: ${bundle.status}`,
    `Design ID: ${bundle.designId}`,
    `Created: ${bundle.createdAt}`,
    "",
    "## Customer",
    `- Name: ${bundle.customer.name}`,
    `- Email: ${bundle.customer.email}`,
    `- Address: ${bundle.customer.address}`,
    `- Shipping: ${bundle.shipping.label}`,
    "",
    "## Garment",
    `- Product: ${bundle.garment.productLabel} (${bundle.garment.productId})`,
    `- Color: ${bundle.garment.colorLabel} · ${bundle.garment.colorHex}`,
    `- Fabric: ${bundle.garment.fabricLabel} (${bundle.garment.fabricId})`,
    `- Size breakdown: ${sizeBreakdownText(bundle.garment.sizeBreakdown)}`,
    "",
    "## Print specification",
    "| Zone | Ink | Tier | Physical size | Pixels / actual DPI | File |",
    "| --- | --- | --- | --- | --- | --- |",
  ];
  for (const spec of bundle.printSpecs) {
    lines.push(
      `| ${spec.zoneLabel} | ${spec.inkMethods.join(", ")} | ${
        spec.printSizeTier
      } | ${spec.widthCm.toFixed(2)} × ${spec.heightCm.toFixed(
        2,
      )} cm | ${spec.widthPx} × ${spec.heightPx} px / ${spec.actualDpi.toFixed(
        1,
      )} DPI | ${spec.assetFilename} |`,
    );
  }
  lines.push(
    "",
    "## Files",
    ...bundle.assets.map((asset) => `- ${asset.path}`),
    "",
    "The print PNGs use a transparent background. Place the artwork by its "
      + "physical dimensions; the dashed safe-zone guide in the editor is not "
      + "included in production files.",
    "",
  );
  return lines.join("\n");
}

/** Human-readable size label for one cart line. */
export function cartLineLabel(item: CartItem): string {
  return `${productById(item.config.productId).label} · ${
    sizeById(item.config.sizeId).label
  } · ${colorById(item.config.colorId).label}`;
}
