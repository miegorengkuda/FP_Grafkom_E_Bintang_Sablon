import { SCENE_FLOOR_Y } from "./scene-layout";

// Allow space for furniture in front of the walls and the 3 m camera orbit.
export const ROOM_HALF = 3.9;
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

/** Floor-origin placement of the rack in scene coordinates. */
export const WARDROBE_POSITION: [number, number, number] = [
  0,
  SCENE_FLOOR_Y,
  -1.02,
];
