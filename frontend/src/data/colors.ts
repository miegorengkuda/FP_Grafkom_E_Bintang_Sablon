/** Frozen garment colour contract. Ids are stable, the hex value is the base colour. */
export const COLOR_IDS = [
  "biru-tinta",
  "kapur",
  "arang",
  "terakota",
  "zaitun",
  "lavender",
] as const;

export type ColorId = (typeof COLOR_IDS)[number];

export interface ColorDefinition {
  readonly id: ColorId;
  readonly label: string;
  readonly hex: string;
}

export const COLORS: readonly ColorDefinition[] = [
  { id: "biru-tinta", label: "Biru tinta", hex: "#344b75" },
  { id: "kapur", label: "Kapur", hex: "#ede8d9" },
  { id: "arang", label: "Arang", hex: "#393b40" },
  { id: "terakota", label: "Terakota", hex: "#a14c37" },
  { id: "zaitun", label: "Zaitun", hex: "#74794e" },
  { id: "lavender", label: "Lavender", hex: "#a397bd" },
];

export function isColorId(value: unknown): value is ColorId {
  return (
    typeof value === "string" && (COLOR_IDS as readonly string[]).includes(value)
  );
}

export function colorById(id: ColorId): ColorDefinition {
  const found = COLORS.find((color) => color.id === id);
  if (!found) {
    throw new Error(`Unknown colour id: ${id}`);
  }
  return found;
}

/**
 * Reverse lookup used when migrating the v1 draft, which stored the hex value
 * instead of a colour id.
 */
export function colorIdByHex(hex: string): ColorId | null {
  const wanted = hex.trim().toLowerCase();
  const found = COLORS.find(
    (color) => color.hex.trim().toLowerCase() === wanted,
  );
  return found ? found.id : null;
}
