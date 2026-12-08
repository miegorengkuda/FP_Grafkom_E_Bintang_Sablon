import { HANGER_POSITION_Y, HANGER_X, RAIL_POSITION_Y } from "./wardrobe-layout";

export interface WardrobeProps {
  /** Kept visible by default so the temporary settings panel can control it. */
  readonly visible?: boolean;
  readonly position?: [number, number, number];
}

const WOOD = "#2b211b";
const WOOD_EDGE = "#49382d";
const METAL = "#8f8a82";
const FABRIC = "#6e6257";

function Hanger({ x }: { readonly x: number }) {
  return (
    <group position={[x, HANGER_POSITION_Y, 0]}>
      {/* Hook */}
      <mesh castShadow position={[0, 0.085, 0]} rotation-z={Math.PI / 2}>
        <torusGeometry args={[0.045, 0.008, 6, 14, Math.PI]} />
        <meshStandardMaterial color={METAL} roughness={0.28} metalness={0.78} />
      </mesh>
      {/* Sloped shoulders */}
      <mesh castShadow position={[-0.055, -0.025, 0]} rotation-z={-0.32}>
        <cylinderGeometry args={[0.01, 0.01, 0.16, 6]} />
        <meshStandardMaterial color={METAL} roughness={0.28} metalness={0.78} />
      </mesh>
      <mesh castShadow position={[0.055, -0.025, 0]} rotation-z={0.32}>
        <cylinderGeometry args={[0.01, 0.01, 0.16, 6]} />
        <meshStandardMaterial color={METAL} roughness={0.28} metalness={0.78} />
      </mesh>
      {/* Simple garment silhouette to give the rail scale. */}
      <mesh castShadow position={[0, -0.17, 0]}>
        <boxGeometry args={[0.22, 0.24, 0.035]} />
        <meshStandardMaterial color={FABRIC} roughness={0.9} />
      </mesh>
    </group>
  );
}

/**
 * Temporary primitive wardrobe for the un-merged M5 asset. It is real 3D
 * geometry, not a CSS backdrop; the final model can replace this component
 * without changing the surrounding integration.
 */
export function Wardrobe({
  visible = true,
  position = [0, 0.18, -1.02],
}: WardrobeProps) {
  if (!visible) {
    return null;
  }

  return (
    <group position={position}>
      {/* Back panel */}
      <mesh receiveShadow position={[0, 0.12, -0.18]}>
        <boxGeometry args={[2.5, 2.15, 0.08]} />
        <meshStandardMaterial color={WOOD} roughness={0.82} />
      </mesh>

      {/* Uprights */}
      <mesh castShadow receiveShadow position={[-1.24, 0.12, 0]}>
        <boxGeometry args={[0.12, 2.2, 0.28]} />
        <meshStandardMaterial color={WOOD_EDGE} roughness={0.76} />
      </mesh>
      <mesh castShadow receiveShadow position={[1.24, 0.12, 0]}>
        <boxGeometry args={[0.12, 2.2, 0.28]} />
        <meshStandardMaterial color={WOOD_EDGE} roughness={0.76} />
      </mesh>

      {/* Shelves */}
      <mesh castShadow receiveShadow position={[0, 1.12, 0]}>
        <boxGeometry args={[2.36, 0.1, 0.31]} />
        <meshStandardMaterial color={WOOD_EDGE} roughness={0.72} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, -0.94, 0]}>
        <boxGeometry args={[2.36, 0.1, 0.31]} />
        <meshStandardMaterial color={WOOD_EDGE} roughness={0.72} />
      </mesh>

      {/* Hanging rail */}
      <mesh castShadow position={[0, RAIL_POSITION_Y, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.025, 0.025, 2.28, 16]} />
        <meshStandardMaterial color={METAL} roughness={0.26} metalness={0.82} />
      </mesh>

      {HANGER_X.map((x) => (
        <Hanger key={x} x={x} />
      ))}

      {/* Side storage boxes keep the shelf from reading empty. */}
      <mesh castShadow position={[-0.82, 1.29, 0.01]}>
        <boxGeometry args={[0.42, 0.24, 0.23]} />
        <meshStandardMaterial color="#5b4b3d" roughness={0.85} />
      </mesh>
      <mesh castShadow position={[0.78, 1.29, 0.01]}>
        <boxGeometry args={[0.48, 0.24, 0.23]} />
        <meshStandardMaterial color="#363f3b" roughness={0.85} />
      </mesh>
    </group>
  );
}
