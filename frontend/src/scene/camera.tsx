import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type * as THREE from "three";
import type { ProductId } from "../data/products";
import {
  cameraPositionForView,
  cameraTargetY,
  type CameraView,
} from "./camera-presets";

export type { CameraView } from "./camera-presets";

export interface CameraRigProps {
  readonly view: CameraView;
  readonly productId: ProductId;
}

/**
 * Places the camera on the front or the back of the garment and lets the user
 * orbit within clamped limits. Re-seats the camera whenever view or product
 * changes; orbiting in between those changes is left to OrbitControls.
 */
export function CameraRig({ view, productId }: CameraRigProps) {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as
    | { target: THREE.Vector3; update: () => void }
    | null;
  const size = useThree((state) => state.size);
  const aspect = size.height > 0 ? size.width / size.height : 1;

  useEffect(() => {
    const targetY = cameraTargetY(productId);
    const position = cameraPositionForView(view, productId, aspect);
    camera.position.set(position.x, position.y, position.z);
    camera.lookAt(0, targetY, 0);
    if (controls) {
      controls.target.set(0, targetY, 0);
      controls.update();
    }
  }, [camera, controls, view, productId, aspect]);

  return (
    <OrbitControls
      makeDefault
      enablePan={false}
      minDistance={0.62}
      maxDistance={3}
      minPolarAngle={0.35}
      maxPolarAngle={Math.PI - 0.35}
    />
  );
}
