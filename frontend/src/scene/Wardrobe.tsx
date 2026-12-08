import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";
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

/**
 * Hangers and garment silhouettes share regular spacing, so all four parts use
 * instanced meshes instead of creating five groups of meshes each.
 */
function InstancedHangers() {
  const hooks = useRef<THREE.InstancedMesh>(null);
  const leftArms = useRef<THREE.InstancedMesh>(null);
  const rightArms = useRef<THREE.InstancedMesh>(null);
  const garments = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const setMatrix = (
      target: THREE.InstancedMesh | null,
      index: number,
      position: [number, number, number],
      rotationZ = 0,
    ) => {
      if (!target) {
        return;
      }
      dummy.position.set(...position);
      dummy.rotation.set(0, 0, rotationZ);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      target.setMatrixAt(index, dummy.matrix);
    };

    HANGER_X.forEach((x, index) => {
      setMatrix(hooks.current, index, [x, HANGER_POSITION_Y + 0.085, 0]);
      setMatrix(leftArms.current, index, [x - 0.055, HANGER_POSITION_Y - 0.025, 0], -0.32);
      setMatrix(rightArms.current, index, [x + 0.055, HANGER_POSITION_Y - 0.025, 0], 0.32);
      setMatrix(garments.current, index, [x, HANGER_POSITION_Y - 0.17, 0]);
    });

    for (const mesh of [
      hooks.current,
      leftArms.current,
      rightArms.current,
      garments.current,
    ]) {
      if (mesh) {
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }, []);

  return (
    <>
      <instancedMesh
        ref={hooks}
        args={[undefined, undefined, HANGER_X.length]}
        frustumCulled={false}
      >
        <torusGeometry args={[0.045, 0.008, 6, 14, Math.PI]} />
        <meshStandardMaterial color={METAL} roughness={0.28} metalness={0.78} />
      </instancedMesh>
      <instancedMesh
        ref={leftArms}
        args={[undefined, undefined, HANGER_X.length]}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.01, 0.01, 0.16, 6]} />
        <meshStandardMaterial color={METAL} roughness={0.28} metalness={0.78} />
      </instancedMesh>
      <instancedMesh
        ref={rightArms}
        args={[undefined, undefined, HANGER_X.length]}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.01, 0.01, 0.16, 6]} />
        <meshStandardMaterial color={METAL} roughness={0.28} metalness={0.78} />
      </instancedMesh>
      <instancedMesh
        ref={garments}
        args={[undefined, undefined, HANGER_X.length]}
        frustumCulled={false}
        receiveShadow
      >
        <boxGeometry args={[0.22, 0.24, 0.035]} />
        <meshStandardMaterial color={FABRIC} roughness={0.9} />
      </instancedMesh>
    </>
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

      {/* Hanging rail does not need to cast a shadow at this scene scale. */}
      <mesh position={[0, RAIL_POSITION_Y, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.025, 0.025, 2.28, 16]} />
        <meshStandardMaterial color={METAL} roughness={0.26} metalness={0.82} />
      </mesh>

      <InstancedHangers />

      {/* Side storage boxes keep the shelf from reading empty. */}
      <mesh receiveShadow position={[-0.82, 1.29, 0.01]}>
        <boxGeometry args={[0.42, 0.24, 0.23]} />
        <meshStandardMaterial color="#5b4b3d" roughness={0.85} />
      </mesh>
      <mesh receiveShadow position={[0.78, 1.29, 0.01]}>
        <boxGeometry args={[0.48, 0.24, 0.23]} />
        <meshStandardMaterial color="#363f3b" roughness={0.85} />
      </mesh>
    </group>
  );
}
