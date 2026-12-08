/** Frozen print-zone contract. One design per zone, projected onto the baked meshes. */
export const ZONE_IDS = ["front", "back", "left", "right"] as const;

export type ZoneId = (typeof ZONE_IDS)[number];

export interface ZoneDefinition {
  readonly id: ZoneId;
  readonly label: string;
  /**
   * Mesh names inside the baked GLB that the decal is projected onto.
   * `body_front` covers single-panel garments, `body_front_L`/`body_front_R`
   * cover the two-panel garments (polo and coach jacket).
   */
  readonly targetMeshes: readonly string[];
}

export const ZONES: readonly ZoneDefinition[] = [
  {
    id: "front",
    label: "Depan",
    targetMeshes: ["body_front", "body_front_L", "body_front_R"],
  },
  { id: "back", label: "Belakang", targetMeshes: ["body_back"] },
  { id: "left", label: "Lengan kiri", targetMeshes: ["sleeve_L"] },
  { id: "right", label: "Lengan kanan", targetMeshes: ["sleeve_R"] },
];

export function isZoneId(value: unknown): value is ZoneId {
  return (
    typeof value === "string" && (ZONE_IDS as readonly string[]).includes(value)
  );
}

export function zoneById(id: ZoneId): ZoneDefinition {
  const found = ZONES.find((zone) => zone.id === id);
  if (!found) {
    throw new Error(`Unknown zone id: ${id}`);
  }
  return found;
}
