/** Frozen ink contract. Every print method has its own material response. */
export const INK_IDS = [
  "dtf",
  "plastisol",
  "rubber",
  "puff",
  "glow",
] as const;

export type InkId = (typeof INK_IDS)[number];

export interface InkProfile {
  readonly id: InkId;
  readonly label: string;
  /** Extra charge per printed zone, in IDR. */
  readonly surcharge: number;
  /** Surface roughness of the cured ink layer. */
  readonly roughness: number;
  /** Relief of the ink layer used as a bump map, relative units. */
  readonly bumpScale: number;
  /** True when the ink only lights up in night mode. */
  readonly glowsInTheDark: boolean;
}

export const INKS: readonly InkProfile[] = [
  {
    id: "dtf",
    label: "DTF",
    surcharge: 15000,
    roughness: 0.48,
    bumpScale: 0,
    glowsInTheDark: false,
  },
  {
    id: "plastisol",
    label: "Plastisol",
    surcharge: 20000,
    roughness: 0.24,
    bumpScale: 0,
    glowsInTheDark: false,
  },
  {
    id: "rubber",
    label: "Rubber",
    surcharge: 18000,
    roughness: 0.88,
    bumpScale: 0.0007,
    glowsInTheDark: false,
  },
  {
    id: "puff",
    label: "Timbul / Puff",
    surcharge: 25000,
    roughness: 0.93,
    bumpScale: 0.004,
    glowsInTheDark: false,
  },
  {
    id: "glow",
    label: "Glow in the Dark",
    surcharge: 30000,
    roughness: 0.93,
    bumpScale: 0,
    glowsInTheDark: true,
  },
];

export function isInkId(value: unknown): value is InkId {
  return (
    typeof value === "string" && (INK_IDS as readonly string[]).includes(value)
  );
}

export function inkById(id: InkId): InkProfile {
  const found = INKS.find((ink) => ink.id === id);
  if (!found) {
    throw new Error(`Unknown ink id: ${id}`);
  }
  return found;
}
