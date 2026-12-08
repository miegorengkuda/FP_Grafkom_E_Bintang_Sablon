/** Frozen size contract. Every size is baked into its own GLB, never scaled at runtime. */
export const SIZE_IDS = ["S", "M", "L", "XL", "XXL"] as const;

export type SizeId = (typeof SIZE_IDS)[number];

export interface SizeDefinition {
  readonly id: SizeId;
  readonly label: string;
  /** Extra charge per piece on top of the product base price, in IDR. */
  readonly surcharge: number;
}

export const SIZES: readonly SizeDefinition[] = [
  { id: "S", label: "S", surcharge: 0 },
  { id: "M", label: "M", surcharge: 0 },
  { id: "L", label: "L", surcharge: 0 },
  { id: "XL", label: "XL", surcharge: 5000 },
  { id: "XXL", label: "XXL", surcharge: 10000 },
];

export function isSizeId(value: unknown): value is SizeId {
  return (
    typeof value === "string" && (SIZE_IDS as readonly string[]).includes(value)
  );
}

export function sizeById(id: SizeId): SizeDefinition {
  const found = SIZES.find((size) => size.id === id);
  if (!found) {
    throw new Error(`Unknown size id: ${id}`);
  }
  return found;
}
