import { useLayoutEffect, useRef } from "react";
import { RoundedBox } from "@react-three/drei";
import { Euler, PlaneGeometry, Vector3, type Group } from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { Wardrobe } from "./Wardrobe";
import type { SceneMode } from "./lighting-profiles";
import { SCENE_FLOOR_Y } from "./scene-layout";
import { MOCKUP_EXCLUDED_OBJECT_FLAG } from "./mockup-capture";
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
    <mesh castShadow receiveShadow position={pos}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
    </mesh>
  );
}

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
      <Vase />
      <Box size={[2.2, 0.05, 0.3]} pos={[0, 1.75, 0.15]} />
      <Box size={[0.4, 0.22, 0.24]} pos={[-0.6, 1.885, 0.15]} color="#f4f1ea" />
      <Box size={[0.4, 0.22, 0.24]} pos={[0.1, 1.885, 0.15]} color="#f4f1ea" />
    </>
  );
}

function Vase({ position = [0.67, 0.95, 0.26] }: { position?: V3 }) {
  return (
    <group position={position}>
      <mesh castShadow receiveShadow position-y={0.12}>
        <cylinderGeometry args={[0.075, 0.11, 0.24, 16]} />
        <meshStandardMaterial color="#759282" roughness={0.3} />
      </mesh>
      {[-1, 0, 1].map((side) => (
        <group key={side} position-y={0.2} rotation-z={side * 0.28}>
          <mesh castShadow position-y={0.11}>
            <cylinderGeometry args={[0.006, 0.006, 0.22, 5]} />
            <meshStandardMaterial color="#426447" />
          </mesh>
          <mesh castShadow receiveShadow position-y={0.24} scale={[1, 0.65, 1]}>
            <sphereGeometry args={[0.044, 8, 6]} />
            <meshStandardMaterial color={side === 0 ? "#f7d49f" : "#d87868"} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Bag({ position, color, width }: { position: V3; color: string; width: number }) {
  return (
    <group position={position}>
      <RoundedBox castShadow receiveShadow args={[width, 0.32, 0.16]} radius={0.035} smoothness={2} position-y={0.16}>
        <meshStandardMaterial color={color} roughness={0.82} />
      </RoundedBox>
      <RoundedBox castShadow receiveShadow args={[width * 0.94, 0.19, 0.04]} radius={0.018} smoothness={2} position={[0, 0.222, 0.084]}>
        <meshStandardMaterial color={color} roughness={0.68} />
      </RoundedBox>
      {[-1, 1].map((side) => (
        <group key={side} position-x={side * width * 0.28}>
          <Box size={[0.045, 0.16, 0.012]} pos={[0, 0.185, 0.11]} color="#262a28" />
          <Box size={[0.051, 0.035, 0.02]} pos={[0, 0.135, 0.121]} color="#89867c" metalness={0.7} />
        </group>
      ))}
    </group>
  );
}

const BOOK_COLORS = ["#585d79", "#934d45", "#c1a16e", "#436361", "#79835b", "#ded3bb", "#695267"] as const;

function DisplayShelf() {
  const gray = "#787d84";
  return (
    <>
      {[-0.975, 0.975].map((x) => (
        <Box key={x} size={[0.05, 1.81, 0.44]} pos={[x, 0.905, 0.23]} color={gray} />
      ))}
      <Box size={[2, 1.81, 0.035]} pos={[0, 0.905, 0.028]} color="#545960" />
      {[0.12, 0.66, 1.2, 1.78].map((y) => (
        <Box key={y} size={[2, 0.06, 0.45]} pos={[0, y, 0.23]} color={gray} />
      ))}
      {[0.69, 1.23].map((y, row) => (
        <group key={y}>
          {BOOK_COLORS.map((color, index) => {
            const height = 0.25 + ((index + row * 2) % 5) * 0.029;
            const width = index % 2 === 0 ? 0.105 : 0.075;
            const x = (row === 0 ? -0.77 : -0.41) + index * 0.114;
            return (
              <group key={color} position={[x, y + height / 2, 0.29]}>
                <Box size={[width, height, 0.235]} pos={[0, 0, 0]} color={color} />
                <Box size={[width * 0.68, 0.012, 0.002]} pos={[0, height * 0.26, 0.118]} color="#dbcdab" />
              </group>
            );
          })}
        </group>
      ))}
      <Bag position={[-0.49, 0.15, 0.25]} color="#71604c" width={0.67} />
      <Bag position={[0.48, 0.15, 0.25]} color="#485554" width={0.57} />
      <Vase position={[-0.49, 1.81, 0.24]} />
      <group position={[0.45, 1.81, 0.24]}>
        <Box size={[0.22, 0.045, 0.21]} pos={[0, 0.0225, 0]} color="#444951" />
        <mesh position-y={0.18} rotation-z={0.19} scale={[0.105, 0.155, 0.105]}>
          <octahedronGeometry />
          <meshPhysicalMaterial color="#a4d6e0" transparent opacity={0.65} roughness={0.1} metalness={0.12} clearcoat={1} depthWrite={false} />
        </mesh>
      </group>
    </>
  );
}

function BuiltInWardrobe() {
  const width = ROOM_HALF * 2 - 0.28;
  const cabinetWidth = (width - 2.64) / 2;
  const cabinetCenter = 1.32 + cabinetWidth / 2;
  return (
    <>
      <Box size={[width, 2.65, 0.06]} pos={[0, 1.325, 0.035]} color="#432e22" />
      <Box size={[width, 0.09, 0.64]} pos={[0, 2.605, 0.32]} color="#805c42" />
      <Box size={[width, 0.08, 0.64]} pos={[0, 0.04, 0.32]} color="#805c42" />
      {[-cabinetCenter, cabinetCenter].map((x) => (
        <group key={x} position-x={x}>
          <Box size={[cabinetWidth, 2.48, 0.56]} pos={[0, 1.32, 0.32]} color="#967255" />
          {[-1, 1].map((side) => (
            <group key={side} position-x={side * cabinetWidth / 4}>
              <Box size={[cabinetWidth / 2 - 0.025, 2.42, 0.045]} pos={[0, 1.32, 0.62]} color="#b99068" />
              <Box size={[0.025, 0.22, 0.03]} pos={[-side * (cabinetWidth / 4 - 0.14), 1.29, 0.66]} color={GOLD} />
            </group>
          ))}
        </group>
      ))}
      <Wardrobe position={[0, 0.08, 0.34]} />
    </>
  );
}

function Seat({ width, pos }: { width: number; pos: V3 }) {
  const color = "#7b8e83";
  return (
    <group position={pos}>
      <Box size={[width, 0.13, 0.7]} pos={[0, 0.15, 0.45]} color="#50392b" />
      <Box size={[width - 0.24, 0.22, 0.63]} pos={[0, 0.32, 0.49]} color={color} />
      <Box size={[width, 0.52, 0.17]} pos={[0, 0.53, 0.16]} color={color} />
      {[-1, 1].map((side) => (
        <group key={side} position-x={side * (width / 2 - 0.07)}>
          <Box size={[0.14, 0.35, 0.66]} pos={[0, 0.39, 0.47]} color={color} />
          {[0.18, 0.72].map((z) => (
            <Box key={z} size={[0.052, 0.095, 0.052]} pos={[0, 0.0475, z]} color="#50392b" />
          ))}
        </group>
      ))}
    </group>
  );
}

const STUDIOS = [
  { x: -2.45, intensity: 2.1, color: "#fff1d9" },
  { x: 2.45, intensity: 1.05, color: "#e5eeff" },
] as const;
const STUDIO_Z = 2.35;
const STUDIO_HEAD_Y = 2.02;
// Compensate for the slimmer frame so the tilted softbox keeps its top height.
const STUDIO_DIFFUSER_Y = 0.044;
const STUDIO_DIFFUSER_Z = 0.097;
const CEILING_LIGHT_Y = ROOM_HEIGHT - 0.1;
const CEILING_LIGHT_Z = 0.44;

function studioHeadYaw(x: number): number {
  return Math.atan2(-x, -STUDIO_Z);
}

function studioLightPosition(x: number): V3 {
  // Start the rays just beyond the diffuser so its own housing can't block them.
  return new Vector3(0, STUDIO_DIFFUSER_Y, STUDIO_DIFFUSER_Z + 0.02)
    .applyEuler(new Euler(0.24, studioHeadYaw(x), 0, "YXZ"))
    .add(new Vector3(x, SCENE_FLOOR_Y + STUDIO_HEAD_Y, STUDIO_Z))
    .toArray();
}

function StudioStand() {
  return (
    <>
      <mesh castShadow receiveShadow position-y={STUDIO_HEAD_Y / 2}>
        <cylinderGeometry args={[0.015, 0.022, STUDIO_HEAD_Y, 10]} />
        <meshStandardMaterial color="#242321" roughness={0.42} metalness={0.55} />
      </mesh>
      {[0, 2 * Math.PI / 3, 4 * Math.PI / 3].map((yaw) => (
        <group key={yaw} rotation-y={yaw}>
          <group position={[0.17, 0.205, 0]} rotation-z={-Math.atan2(0.37, 0.34)}>
            <Box size={[Math.hypot(0.37, 0.34), 0.026, 0.026]} pos={[0, 0, 0]} color="#242321" />
          </group>
          <group position={[0.105, 0.132, 0]} rotation-z={0.32}>
            <Box size={[0.22, 0.012, 0.014]} pos={[0, 0, 0]} color="#302e2b" />
          </group>
        </group>
      ))}
      <Box size={[0.07, 0.047, 0.05]} pos={[0.014, 0.39, 0]} color="#292724" />
      <Box size={[0.072, 0.044, 0.046]} pos={[0.016, 1.48, 0]} color="#292724" />
    </>
  );
}

function Fixtures({ ceilingGlow, studioOn }: { ceilingGlow: number; studioOn: boolean }) {
  return (
    <>
      <mesh position={[0, CEILING_LIGHT_Y, CEILING_LIGHT_Z]}>
        <cylinderGeometry args={[0.26, 0.24, 0.16, 24]} />
        <meshStandardMaterial color="#d4c8ba" emissive="#fff0d6" emissiveIntensity={ceilingGlow} />
      </mesh>
      {STUDIOS.map(({ x, color }) => (
        <group key={x} position={[x, 0, STUDIO_Z]}>
          <StudioStand />
          <group position-y={STUDIO_HEAD_Y} rotation={[0.24, studioHeadYaw(x), 0, "YXZ"]}>
            <Box size={[0.09, 0.082, 0.21]} pos={[0, 0, -0.1]} color="#242321" />
            {/* Four flat fabric faces taper from the diffuser to the lamp mount. */}
            <group position={[0, STUDIO_DIFFUSER_Y, -0.055]} scale={[0.55 / Math.SQRT2, 0.72 / Math.SQRT2, 1]}>
              <mesh castShadow receiveShadow rotation={[Math.PI / 2, Math.PI / 4, 0]}>
                <cylinderGeometry args={[1, 0.14, 0.29, 4]} />
                <meshStandardMaterial color="#1e1d20" roughness={0.9} />
              </mesh>
            </group>
            <Box size={[0.55, 0.72, 0.012]} pos={[0, STUDIO_DIFFUSER_Y, 0.09]} color="#252428" />
            <mesh position={[0, STUDIO_DIFFUSER_Y, STUDIO_DIFFUSER_Z]}>
              <planeGeometry args={[0.516, 0.686]} />
              <meshStandardMaterial color={studioOn ? "#d7d2cb" : "#78746e"} emissive={color} emissiveIntensity={studioOn ? 0.85 : 0} />
            </mesh>
          </group>
        </group>
      ))}
    </>
  );
}

export function StudioLights({ mode }: { mode: SceneMode }) {
  const day = mode === "day";
  return (
    <>
      <spotLight
        position={[0, SCENE_FLOOR_Y + CEILING_LIGHT_Y - 0.1, CEILING_LIGHT_Z]}
        color={day ? "#fff0d6" : "#ffcf99"}
        intensity={day ? 3.5 : 2.5}
        angle={1.22}
        // Keep direct light on furniture at the edge of the room.
        penumbra={0.35}
        distance={8}
        castShadow
        shadow-mapSize={[1536, 1536]}
        shadow-camera-near={0.15}
        shadow-camera-far={8}
        shadow-normalBias={0.003}
      />
      {day && STUDIOS.map(({ x, intensity, color }, index) => (
        <spotLight
          key={x}
          position={studioLightPosition(x)}
          color={color}
          intensity={intensity * 10}
          angle={0.86}
          penumbra={0.5}
          distance={12}
          castShadow
          shadow-mapSize={index === 0 ? [1536, 1536] : [1024, 1024]}
          shadow-radius={index === 0 ? 1 : 3}
          shadow-intensity={index === 0 ? 1 : 0.55}
          shadow-camera-near={0.1}
          shadow-camera-far={12}
          shadow-normalBias={0.004}
        />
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

  return <group ref={mount} position={[0.85, 1.1, 0.105]} />;
}

/** Side D: door, mirror and cream panels. */
function DoorWall() {
  return (
    <>
      <Box size={[1.1, 2.38, 0.085]} pos={[-0.9, 1.19, 0.0425]} color="#b8aa91" />
      <Box size={[1, 2.3, 0.09]} pos={[-0.9, 1.15, 0.065]} color="#d8ccb6" />
      <Box size={[0.06, 0.12, 0.06]} pos={[-0.5, 1.05, 0.14]} color={GOLD} roughness={0.3} metalness={0.8} />
      <Box size={[1.3, 2.1, 0.1]} pos={[0.85, 1.1, 0.05]} color="#4a3a2d" />
      <Mirror />
    </>
  );
}

/**
 * Closed box room: four walls always fill the view while the camera orbits.
 * Wall-local coordinates use y=0 for the floor and +z into the room.
 */
export function WardrobeRoom({
  visible = true,
  mode = "day",
  lighting = true,
}: { visible?: boolean; mode?: SceneMode; lighting?: boolean }) {
  if (!visible) {
    return null;
  }
  const unit = {
    A: <><group position-x={-1.45}><Drawers /></group><group position-x={1.45}><DisplayShelf /></group></>,
    B: <BuiltInWardrobe />,
    C: <><Seat width={2.15} pos={[-0.9, 0, 0]} /><Seat width={0.88} pos={[1.18, 0, 0]} /></>,
    D: <DoorWall />,
  };

  return (
    <group
      position-y={SCENE_FLOOR_Y}
      userData={{ [MOCKUP_EXCLUDED_OBJECT_FLAG]: true }}
    >
      <Fixtures ceilingGlow={lighting ? (mode === "day" ? 0.75 : 0.24) : 0} studioOn={lighting && mode === "day"} />
      <mesh receiveShadow rotation-x={-Math.PI / 2}>
        <planeGeometry args={[ROOM_HALF * 2, ROOM_HALF * 2]} />
        <meshStandardMaterial color="#8a6a4a" roughness={0.7} />
      </mesh>
      <mesh receiveShadow rotation-x={-Math.PI / 2} position-y={0.004}>
        <circleGeometry args={[1.1, 48]} />
        <meshStandardMaterial color="#7a2e2a" roughness={0.95} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position-y={ROOM_HEIGHT}>
        <planeGeometry args={[ROOM_HALF * 2, ROOM_HALF * 2]} />
        <meshStandardMaterial color="#f1ebe0" roughness={0.9} />
      </mesh>
      {WALLS.map(({ id, position, yaw }) => (
        <group key={id} position={position} rotation-y={yaw}>
          <mesh receiveShadow position-y={ROOM_HEIGHT / 2}>
            <planeGeometry args={[ROOM_HALF * 2, ROOM_HEIGHT]} />
            <meshStandardMaterial color="#c9bfae" roughness={0.9} />
          </mesh>
          {unit[id]}
        </group>
      ))}
    </group>
  );
}
