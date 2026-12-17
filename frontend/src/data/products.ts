import type { SizeId } from "./sizes";

/** Frozen product contract. Ids match the legacy catalogue and must not change. */
export const PRODUCT_IDS = [
  "tshirt",
  "jersey",
  "polo",
  "crew-neck",
  "hoodie",
  "coach-jacket",
] as const;

export type ProductId = (typeof PRODUCT_IDS)[number];

/** Body measurements of one garment size, in centimetres. */
export interface GarmentMeasurements {
  readonly chestCm: number;
  readonly lengthCm: number;
  /** Shoulder-to-cuff length, or null for garments without sleeves in the chart. */
  readonly sleeveCm: number | null;
}

export interface ProductDefinition {
  readonly id: ProductId;
  readonly label: string;
  /** Price of one plain piece, in IDR, before fabric, size and print surcharges. */
  readonly basePrice: number;
  readonly sizeChart: Readonly<Record<SizeId, GarmentMeasurements>>;
}

const TSHIRT_CHART: Readonly<Record<SizeId, GarmentMeasurements>> = {
  S: { chestCm: 47, lengthCm: 67, sleeveCm: null },
  M: { chestCm: 49, lengthCm: 69, sleeveCm: null },
  L: { chestCm: 51, lengthCm: 71, sleeveCm: null },
  XL: { chestCm: 53, lengthCm: 73, sleeveCm: null },
  XXL: { chestCm: 56, lengthCm: 75, sleeveCm: null },
};

const POLO_CHART: Readonly<Record<SizeId, GarmentMeasurements>> = {
  S: { chestCm: 48, lengthCm: 68, sleeveCm: null },
  M: { chestCm: 50, lengthCm: 70, sleeveCm: null },
  L: { chestCm: 52, lengthCm: 72, sleeveCm: null },
  XL: { chestCm: 54, lengthCm: 74, sleeveCm: null },
  XXL: { chestCm: 57, lengthCm: 76, sleeveCm: null },
};

const FLEECE_CHART: Readonly<Record<SizeId, GarmentMeasurements>> = {
  S: { chestCm: 54, lengthCm: 67, sleeveCm: 60 },
  M: { chestCm: 56, lengthCm: 69, sleeveCm: 61 },
  L: { chestCm: 58, lengthCm: 71, sleeveCm: 62 },
  XL: { chestCm: 60, lengthCm: 73, sleeveCm: 63 },
  XXL: { chestCm: 63, lengthCm: 75, sleeveCm: 64 },
};

const JACKET_CHART: Readonly<Record<SizeId, GarmentMeasurements>> = {
  S: { chestCm: 53, lengthCm: 66, sleeveCm: 59 },
  M: { chestCm: 55, lengthCm: 68, sleeveCm: 60 },
  L: { chestCm: 57, lengthCm: 70, sleeveCm: 61 },
  XL: { chestCm: 59, lengthCm: 72, sleeveCm: 62 },
  XXL: { chestCm: 62, lengthCm: 74, sleeveCm: 63 },
};

export const PRODUCTS: readonly ProductDefinition[] = [
  {
    id: "tshirt",
    label: "Kaos",
    basePrice: 85000,
    sizeChart: TSHIRT_CHART,
  },
  {
    id: "jersey",
    label: "Jersey",
    basePrice: 105000,
    sizeChart: TSHIRT_CHART,
  },
  {
    id: "polo",
    label: "Polo",
    basePrice: 125000,
    sizeChart: POLO_CHART,
  },
  {
    id: "crew-neck",
    label: "Crewneck",
    basePrice: 155000,
    sizeChart: FLEECE_CHART,
  },
  {
    id: "hoodie",
    label: "Hoodie",
    basePrice: 195000,
    sizeChart: FLEECE_CHART,
  },
  {
    id: "coach-jacket",
    label: "Coach Jacket",
    basePrice: 215000,
    sizeChart: JACKET_CHART,
  },
];

export function isProductId(value: unknown): value is ProductId {
  return (
    typeof value === "string" &&
    (PRODUCT_IDS as readonly string[]).includes(value)
  );
}

export function productById(id: ProductId): ProductDefinition {
  const found = PRODUCTS.find((product) => product.id === id);
  if (!found) {
    throw new Error(`Unknown product id: ${id}`);
  }
  return found;
}

export function measurementsFor(
  productId: ProductId,
  sizeId: SizeId,
): GarmentMeasurements {
  return productById(productId).sizeChart[sizeId];
}
