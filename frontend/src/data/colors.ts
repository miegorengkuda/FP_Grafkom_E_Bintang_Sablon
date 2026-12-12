/** Garment base colours. Keep existing IDs so saved drafts and carts still resolve. */
export const COLORS = [
  { id: "black", label: "Black", hex: "#141414" },
  { id: "white", label: "White", hex: "#F8F9FA" },
  { id: "biru-tinta", label: "Navy", hex: "#1B263B" },
  { id: "misty-grey-m71", label: "Misty Grey M71", hex: "#B8BCBF" },
  { id: "arang", label: "Dark Grey", hex: "#3E4042" },
  { id: "kapur", label: "Cream", hex: "#EFE6D5" },
  { id: "brown", label: "Brown", hex: "#4E3524" },
  { id: "zaitun", label: "Olive", hex: "#556B2F" },
  { id: "sage-green", label: "Sage Green", hex: "#9CAF88" },
  { id: "red", label: "Red", hex: "#C81D25" },
  { id: "terakota", label: "Brick Red", hex: "#8B3A2B" },
  { id: "baby-blue", label: "Baby Blue", hex: "#A1CAF1" },
  { id: "pink", label: "Pink", hex: "#F48FB1" },
  { id: "light-pink", label: "Light Pink", hex: "#FADADD" },
  { id: "yellow", label: "Yellow", hex: "#F4D03F" },
  { id: "orange", label: "Orange", hex: "#E86100" },
  { id: "ocean-blue", label: "Ocean Blue", hex: "#1E6091" },
  { id: "benhur", label: "Benhur", hex: "#0038A8" },
  { id: "tosca", label: "Tosca", hex: "#2E8B8B" },
  { id: "light-tosca", label: "Light Tosca", hex: "#7FC8C8" },
  { id: "turquoise", label: "Turquoise", hex: "#30D5C8" },
  { id: "lavender", label: "Lilac", hex: "#C8A2C8" },
  { id: "peach", label: "Peach", hex: "#F6B092" },
  { id: "royal-purple", label: "Royal Purple", hex: "#5B2C6F" },
  { id: "green-fuji", label: "Green Fuji", hex: "#1E7B46" },
  { id: "lime", label: "Lime", hex: "#8DB600" },
  { id: "new-olive", label: "New Olive", hex: "#4A5D23" },
  { id: "heart-red", label: "Heart Red", hex: "#B22222" },
  { id: "purple-blue", label: "Purple Blue", hex: "#4B5EAA" },
  { id: "bleached-aqua", label: "Bleached Aqua", hex: "#AEE1E1" },
  { id: "bush-orange", label: "Bush Orange", hex: "#D95D24" },
  { id: "d-jon", label: "D Jon", hex: "#C89D3C" },
  { id: "sycamore", label: "Sycamore", hex: "#6B6D38" },
  { id: "rotten-yellow", label: "Rotten Yellow", hex: "#B59410" },
] as const satisfies readonly { id: string; label: string; hex: string }[];

export type ColorId = (typeof COLORS)[number]["id"];
export const COLOR_IDS = COLORS.map((color) => color.id);

export interface ColorDefinition {
  readonly id: ColorId;
  readonly label: string;
  readonly hex: string;
}

const LEGACY_HEX: Readonly<Partial<Record<string, ColorId>>> = {
  "#344b75": "biru-tinta",
  "#ede8d9": "kapur",
  "#393b40": "arang",
  "#a14c37": "terakota",
  "#74794e": "zaitun",
  "#a397bd": "lavender",
};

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
  return found?.id ?? LEGACY_HEX[wanted] ?? null;
}
