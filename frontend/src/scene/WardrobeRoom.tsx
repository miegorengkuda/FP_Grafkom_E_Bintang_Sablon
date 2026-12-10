import { useLayoutEffect, useRef } from "react";
import { PlaneGeometry, type Group } from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { Wardrobe } from "./Wardrobe";
import { SCENE_FLOOR_Y } from "./scene-layout";
import {
  ROOM_HALF,
  ROOM_HEIGHT,
  WALLS,
} from "./wardrobe-layout";

type V3 = [number, number, number];

const CREAM = "#e6dac4";
const GOLD = "#c9a24b";

function Box({
  size,
  pos,
  color = CREAM,
  roughness = 0.8,
  metalness = 0,
}: {
  size: V3;
  pos: V3;
  color?: string;
  roughness?: number;
  metalness?: number;
}) {
  return (
    <mesh receiveShadow position={pos}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
    </mesh>
  );
}

/** Side B: chest of drawers with folded clothes on top. */
function Drawers() {
  const fronts = [0.14, 0.365, 0.59, 0.815];
  return (
    <>
      <Box size={[1.8, 0.95, 0.5]} pos={[0, 0.475, 0.25]} />
      {fronts.map((y) => (
        <group key={y}>
          <Box size={[1.7, 0.2, 0.03]} pos={[0, y, 0.51]} color="#efe5d2" />
          <Box size={[0.08, 0.03, 0.04]} pos={[0, y, 0.545]} color={GOLD} roughness={0.3} metalness={0.8} />
        </group>
      ))}
      <Box size={[0.5, 0.18, 0.34]} pos={[-0.55, 1.04, 0.3]} color="#5d6f86" roughness={0.95} />
      <Box size={[0.5, 0.14, 0.34]} pos={[0.1, 1.02, 0.3]} color="#8a6f5a" roughness={0.95} />
      <Box size={[0.4, 0.3, 0.22]} pos={[0.7, 1.1, 0.3]} color="#1d1d1f" roughness={0.5} />
      <Box size={[2.2, 0.05, 0.3]} pos={[0, 1.75, 0.15]} />
      <Box size={[0.4, 0.22, 0.24]} pos={[-0.6, 1.885, 0.15]} color="#f4f1ea" />
      <Box size={[0.4, 0.22, 0.24]} pos={[0.1, 1.885, 0.15]} color="#f4f1ea" />
    </>
  );
}

/** Side C: open shoe rack. */
function ShoeRack() {
  const shelves = [0.15, 0.5, 0.85, 1.2, 1.55];
  const shoes = [-0.7, -0.25, 0.2, 0.65];
  return (
    <>
      <Box size={[0.05, 1.7, 0.35]} pos={[-1, 0.85, 0.18]} />
      <Box size={[0.05, 1.7, 0.35]} pos={[1, 0.85, 0.18]} />
      <Box size={[2, 1.7, 0.03]} pos={[0, 0.85, 0.02]} color="#d8ccb6" />
      {shelves.map((y, row) => (
        <group key={y}>
          <Box size={[2, 0.03, 0.35]} pos={[0, y, 0.18]} />
          {shoes.map((x, col) => (
            <Box
              key={x}
              size={[0.26, 0.1, 0.1]}
              pos={[x, y + 0.065, 0.18]}
              color={(row + col) % 2 ? "#2a2321" : "#7a4b32"}
              roughness={0.5}
            />
          ))}
        </group>
      ))}
    </>
  );
}

function Mirror() {
  const mount = useRef<Group>(null);

  useLayoutEffect(() => {
    const group = mount.current;
    if (!group) return;
    const geometry = new PlaneGeometry(1.2, 2);
    // One small render pass, only when the mirror is in the camera frustum.
    const mirror = new Reflector(geometry, {
      color: 0x808080,
      textureWidth: 512,
      textureHeight: 512,
      multisample: 0,
    });
    group.add(mirror);
    return () => {
      group.remove(mirror);
      mirror.dispose();
      geometry.dispose();
    };
  }, []);

  return <group ref={mount} position={[0.85, 1.1, 0.045]} />;
}

/** Side D: door, mirror and cream panels. */
function DoorWall() {
  return (
    <>
      <Box size={[1, 2.3, 0.06]} pos={[-0.9, 1.15, 0.03]} color="#d8ccb6" />
      <Box size={[0.06, 0.12, 0.06]} pos={[-0.5, 1.05, 0.09]} color={GOLD} roughness={0.3} metalness={0.8} />
      <Box size={[1.3, 2.1, 0.04]} pos={[0.85, 1.1, 0.02]} color="#4a3a2d" />
      <Mirror />
    </>
  );
}

/**
 * Closed box room: four walls always fill the view while the camera orbits.
 * Each wall carries one unit; A reuses the existing Wardrobe. Local frame per
 * wall: y=0 floor, z=0 wall surface, +z into the room.
 */
export function WardrobeRoom({ visible = true }: { visible?: boolean }) {
  if (!visible) {
    return null;
  }
  const unit = { A: null, B: <Drawers />, C: <ShoeRack />, D: <DoorWall /> };

  return (
    <group position-y={SCENE_FLOOR_Y}>
      {/* No shadow on the floor: the ground shadow plane in Lighting owns it. */}
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[ROOM_HALF * 2, ROOM_HALF * 2]} />
        <meshStandardMaterial color="#8a6a4a" roughness={0.7} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.004}>
        <circleGeometry args={[1.1, 48]} />
        <meshStandardMaterial color="#7a2e2a" roughness={0.95} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position-y={ROOM_HEIGHT}>
        <planeGeometry args={[ROOM_HALF * 2, ROOM_HALF * 2]} />
        <meshStandardMaterial color="#f1ebe0" roughness={0.9} />
      </mesh>
      {WALLS.map(({ id, position, yaw }) => (
        <group key={id} position={position} rotation-y={yaw}>
          <mesh position-y={ROOM_HEIGHT / 2}>
            <planeGeometry args={[ROOM_HALF * 2, ROOM_HEIGHT]} />
            <meshStandardMaterial color="#c9bfae" roughness={0.9} />
          </mesh>
          {id === "A" ? <Wardrobe position={[0, 0, 0.29]} /> : unit[id]}
        </group>
      ))}
    </group>
  );
}
