import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useGLTF } from "@react-three/drei";
import { WARDROBE_PATHS } from "./environment-assets";
import {
  WARDROBE_HANGER_X,
  WARDROBE_HANGER_Y,
  WARDROBE_POSITION,
  WARDROBE_SHELF_Y,
} from "./wardrobe-layout";
import { cloneForScene, singleMaterial, singleMesh } from "./glb-utils";

export interface WardrobeProps {
  /** Kept visible by default so the temporary settings panel can control it. */
  readonly visible?: boolean;
  readonly position?: [number, number, number];
}

/** Instanced module renderer used for the repeated shelves and hangers. */
function InstancedMeshes({
  meshes,
  positions,
}: {
  readonly meshes: readonly THREE.Mesh[];
  readonly positions: readonly (readonly [number, number, number])[];
}) {
  const refs = useRef<Array<THREE.InstancedMesh | null>>([]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    meshes.forEach((_, meshIndex) => {
      const target = refs.current[meshIndex];
      if (!target) {
        return;
      }
      positions.forEach((position, instanceIndex) => {
        dummy.position.set(position[0], position[1], position[2]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        target.setMatrixAt(instanceIndex, dummy.matrix);
      });
      target.instanceMatrix.needsUpdate = true;
    });
  }, [meshes, positions]);

  return (
    <>
      {meshes.map((mesh, index) => (
        <instancedMesh
          key={index}
          ref={(node) => {
            refs.current[index] = node;
          }}
          args={[mesh.geometry, singleMaterial(mesh), positions.length]}
          castShadow
          receiveShadow
          frustumCulled={false}
        />
      ))}
    </>
  );
}

function WardrobeModel({
  position = WARDROBE_POSITION,
}: Pick<WardrobeProps, "position">) {
  const rackGltf = useGLTF(WARDROBE_PATHS.rack);
  const shelfGltf = useGLTF(WARDROBE_PATHS.shelf);
  const hangerGltf = useGLTF(WARDROBE_PATHS.hanger);

  const rack = useMemo(() => cloneForScene(rackGltf.scene), [rackGltf.scene]);
  const shelf = useMemo(() => singleMesh(shelfGltf.scene, "wardrobe shelf"), [shelfGltf.scene]);
  const hanger = useMemo(
    () => singleMesh(hangerGltf.scene, "wardrobe hanger"),
    [hangerGltf.scene],
  );

  const shelfPositions = useMemo(
    () => WARDROBE_SHELF_Y.map((y) => [0, y, 0] as const),
    [],
  );
  const hangerPositions = useMemo(
    () => WARDROBE_HANGER_X.map((x) => [x, WARDROBE_HANGER_Y, 0] as const),
    [],
  );

  return (
    <group position={position}>
      <primitive object={rack} />
      <InstancedMeshes meshes={[shelf]} positions={shelfPositions} />
      <InstancedMeshes meshes={[hanger]} positions={hangerPositions} />
    </group>
  );
}

/**
 * M5 wardrobe made from the delivered rack, shelf and hanger modules.
 * Repeated modules are instanced; placement follows wardrobe/manifest.json.
 */
export function Wardrobe({
  visible = true,
  position = WARDROBE_POSITION,
}: WardrobeProps) {
  if (!visible) {
    return null;
  }
  return <WardrobeModel position={position} />;
}
