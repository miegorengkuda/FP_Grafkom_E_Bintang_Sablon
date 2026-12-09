/** Shared wardrobe layout. Kept pure so instancing can be tested without a GPU. */
export const HANGER_X = [-0.72, -0.36, 0, 0.36, 0.72] as const;

<<<<<<< Updated upstream
export const WARDROBE_DIMENSIONS = {
  width: 2.5,
  height: 2.15,
  panelThickness: 0.08,
  depth: 0.28,
} as const;
=======
export const ROOM_HALF = 3.4;
export const ROOM_HEIGHT = 3;
export const WALLS = [
  { id: "A", position: [0, 0, -ROOM_HALF], yaw: 0 },
  { id: "B", position: [ROOM_HALF, 0, 0], yaw: -Math.PI / 2 },
  { id: "C", position: [0, 0, ROOM_HALF], yaw: Math.PI },
  { id: "D", position: [-ROOM_HALF, 0, 0], yaw: Math.PI / 2 },
] as const;

/** Baked wardrobe modules, relative to their local floor-origin. */
export const WARDROBE_SHELF_Y = [0.12, 2.04] as const;
export const WARDROBE_HANGER_X = [-0.8, -0.4, 0, 0.4, 0.8] as const;
export const WARDROBE_HANGER_Y = 1.72;
>>>>>>> Stashed changes

export const HANGER_POSITION_Y = 0.67;
export const RAIL_POSITION_Y = 0.72;
