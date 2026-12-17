/** Frozen fabric contract. Each fabric drives its own texture and material response. */
export const FABRIC_IDS = [
  "cotton-combed",
  "jersey",
  "lacoste-pique",
  "fleece",
  "baby-terry",
  "polyester",
  "drill-taslan",
] as const;

export type FabricId = (typeof FABRIC_IDS)[number];

export interface FabricProfile {
  readonly id: FabricId;
  readonly label: string;
  /** Surface roughness of the woven material. */
  readonly roughness: number;
  /** Extra charge per piece, in IDR. */
  readonly surcharge: number;
  /** Weave relief applied as a bump map, relative units. */
  readonly bumpScale: number;
}

export const FABRICS: readonly FabricProfile[] = [
  {
    id: "cotton-combed",
    label: "Cotton Combed",
    roughness: 0.94,
    surcharge: 0,
    bumpScale: 3,
  },
  {
    id: "jersey",
    label: "Jersey",
    roughness: 0.54,
    surcharge: 8000,
    bumpScale: 2,
  },
  {
    id: "lacoste-pique",
    label: "Lacoste/Pique",
    roughness: 0.82,
    surcharge: 14000,
    bumpScale: 6,
  },
  {
    id: "fleece",
    label: "Fleece",
    roughness: 1,
    surcharge: 18000,
    bumpScale: 9,
  },
  {
    id: "baby-terry",
    label: "Baby Terry",
    roughness: 0.9,
    surcharge: 12000,
    bumpScale: 5,
  },
  {
    id: "polyester",
    label: "Polyester",
    roughness: 0.38,
    surcharge: 6000,
    bumpScale: 2,
  },
  {
    id: "drill-taslan",
    label: "Drill/Taslan",
    roughness: 0.74,
    surcharge: 15000,
    bumpScale: 7,
  },
];

export function isFabricId(value: unknown): value is FabricId {
  return (
    typeof value === "string" && (FABRIC_IDS as readonly string[]).includes(value)
  );
}

export function fabricById(id: FabricId): FabricProfile {
  const found = FABRICS.find((fabric) => fabric.id === id);
  if (!found) {
    throw new Error(`Unknown fabric id: ${id}`);
  }
  return found;
}
