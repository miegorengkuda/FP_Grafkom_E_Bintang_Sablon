/** Shared wardrobe layout. Kept pure so instancing can be tested without a GPU. */
export const HANGER_X = [-0.72, -0.36, 0, 0.36, 0.72] as const;

export const WARDROBE_DIMENSIONS = {
  width: 2.5,
  height: 2.15,
  panelThickness: 0.08,
  depth: 0.28,
} as const;

export const HANGER_POSITION_Y = 0.67;
export const RAIL_POSITION_Y = 0.72;
