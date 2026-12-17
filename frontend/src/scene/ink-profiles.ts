import { INK_IDS, type InkId } from "../data/inks";

/**
 * Scene-level ink response layered on top of the frozen ink contract.
 * Roughness and bump relief stay in `data/inks.ts`; this adds the clear coat,
 * surface lift and glow behaviour the renderer needs to tell the five print
 * methods apart.
 */
export interface InkVisualProfile {
  /** Metallic sheen of the cured film. */
  readonly metalness: number;
  /** Clear-coat strength; DTF and plastisol read as a smooth laminate. */
  readonly clearcoat: number;
  readonly clearcoatRoughness: number;
  /** Decal lift off the garment, in metres, so relief inks cast a shadow. */
  readonly lift: number;
  /** Emissive colour used when the glow ink is charged. */
  readonly glowColor: string;
  /** Emissive strength at night; zero for non-glow inks. */
  readonly glowIntensity: number;
  /** Whether the ink feeds the selective bloom pass. */
  readonly bloom: boolean;
}

export const INK_VISUALS: Readonly<Record<InkId, InkVisualProfile>> = {
  dtf: {
    metalness: 0.05,
    clearcoat: 0.3,
    clearcoatRoughness: 0.35,
    lift: 0.0006,
    glowColor: "#9dff98",
    glowIntensity: 0,
    bloom: false,
  },
  plastisol: {
    metalness: 0.12,
    clearcoat: 0.85,
    clearcoatRoughness: 0.18,
    lift: 0.0009,
    glowColor: "#9dff98",
    glowIntensity: 0,
    bloom: false,
  },
  rubber: {
    metalness: 0,
    clearcoat: 0.05,
    clearcoatRoughness: 0.8,
    lift: 0.0012,
    glowColor: "#9dff98",
    glowIntensity: 0,
    bloom: false,
  },
  puff: {
    metalness: 0,
    clearcoat: 0.1,
    clearcoatRoughness: 0.9,
    lift: 0.003,
    glowColor: "#9dff98",
    glowIntensity: 0,
    bloom: false,
  },
  glow: {
    metalness: 0,
    clearcoat: 0,
    clearcoatRoughness: 1,
    lift: 0.0008,
    glowColor: "#9dff98",
    glowIntensity: 2.4,
    bloom: true,
  },
};

export function inkVisual(id: InkId): InkVisualProfile {
  const visual = INK_VISUALS[id];
  if (!visual) {
    throw new Error(`Unknown ink id: ${id}`);
  }
  return visual;
}

/** Every ink in the contract has exactly one visual profile. */
export function inkVisualIds(): readonly InkId[] {
  return INK_IDS;
}
