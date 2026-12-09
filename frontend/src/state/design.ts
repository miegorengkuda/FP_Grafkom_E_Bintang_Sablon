import { ZONE_IDS, type InkId, type ZoneId } from "../data";
import {
  DEFAULT_INK_ID,
  designIdForZone,
  normalizeDesignPlacement,
  type Config,
  type DesignPlacement,
  type DesignSource,
} from "./config";

/** Artwork picked by the customer for one print zone. */
export interface DesignInput {
  readonly image: string;
  readonly name: string;
  readonly source: DesignSource;
  /** Ink used for a brand new design. Existing ink is kept on replacement. */
  readonly inkId?: InkId;
}

export interface DesignOverrides {
  readonly x?: number;
  readonly y?: number;
  readonly scale?: number;
  readonly rotation?: number;
  readonly inkId?: InkId;
}

/**
 * Put artwork into a zone. Placement values of an existing design are kept so
 * replacing the artwork does not move the print; pass overrides to reset them.
 */
export function placeDesign(
  config: Config,
  zone: ZoneId,
  input: DesignInput,
  overrides: DesignOverrides = {},
): Config {
  const previous = config.designs[zone];
  const placement = normalizeDesignPlacement(zone, {
    id: designIdForZone(zone),
    name: input.name,
    image: input.image,
    source: input.source,
    inkId: overrides.inkId ?? input.inkId ?? previous?.inkId ?? DEFAULT_INK_ID,
    x: overrides.x ?? previous?.x ?? 0,
    y: overrides.y ?? previous?.y ?? 0,
    scale: overrides.scale ?? previous?.scale ?? 1,
    rotation: overrides.rotation ?? previous?.rotation ?? 0,
  });
  if (!placement) {
    return config;
  }
  return {
    ...config,
    designs: { ...config.designs, [zone]: placement },
  };
}

/** Change part of an existing placement, clamping every value to its range. */
export function patchDesign(
  config: Config,
  zone: ZoneId,
  patch: Partial<DesignPlacement>,
): Config {
  const current = config.designs[zone];
  if (!current) {
    return config;
  }
  const next = normalizeDesignPlacement(zone, { ...current, ...patch });
  if (!next) {
    return config;
  }
  return {
    ...config,
    designs: { ...config.designs, [zone]: next },
  };
}

/** Remove the design of one zone. */
export function removeDesign(config: Config, zone: ZoneId): Config {
  if (!config.designs[zone]) {
    return config;
  }
  const designs = { ...config.designs };
  delete designs[zone];
  return { ...config, designs };
}

/** Zones that currently carry a design. */
export function printedZones(config: Config): readonly ZoneId[] {
  return ZONE_IDS.filter((zone) => Boolean(config.designs[zone]));
}

/** True when any placed design uses glow ink. */
export function hasGlowInk(config: Config): boolean {
  return ZONE_IDS.some((zone) => config.designs[zone]?.inkId === "glow");
}

/**
 * Designs that can be rendered. A draft stripped after a quota error keeps its
 * placements but loses the artwork; those must not reach the texture loader.
 */
export function renderableDesigns(
  config: Config,
): Partial<Record<ZoneId, DesignPlacement>> {
  const designs: Partial<Record<ZoneId, DesignPlacement>> = {};
  for (const zone of ZONE_IDS) {
    const design = config.designs[zone];
    if (design && design.image.length > 0) {
      designs[zone] = design;
    }
  }
  return designs;
}
