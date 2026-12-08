import { Suspense, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import type { ProductId } from "../data/products";
import { CameraRig, type CameraView } from "./camera";
import { SceneGuard, SceneLoading } from "./failure";

export interface ViewerProps {
  readonly children?: ReactNode;
  /** Which side of the garment faces the camera. Defaults to `front`. */
  readonly view?: CameraView;
  /** Product being shown; positions the target and pulls the camera back for bulky garments. */
  readonly productId?: ProductId;
}

/**
 * Typed replacement for the legacy `Viewer.jsx` canvas.
 *
 * Deliberately small: it owns the render surface, the base lights, the
 * shadow-catching ground plane and the front/back camera rig. Garment,
 * decal and failure-state wiring live in the modules it composes.
 */
export function Viewer({ children, view = "front", productId = "tshirt" }: ViewerProps) {
  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <SceneGuard>
        <Canvas
          shadows
          dpr={[1, 1.6]}
          camera={{ fov: 35, near: 0.01, far: 20, position: [0, 0.05, 2] }}
          gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
        >
          <ambientLight intensity={1.4} />
          <directionalLight
            castShadow
            position={[2, 4, 3]}
            intensity={2.6}
            color="#fff5df"
            shadow-mapSize={[1024, 1024]}
            shadow-camera-left={-1}
            shadow-camera-right={1}
            shadow-camera-top={1}
            shadow-camera-bottom={-1}
            shadow-normalBias={0.004}
          />
          <directionalLight position={[-2, 1, -2]} intensity={1.4} />
          <mesh rotation-x={-Math.PI / 2} position-y={-0.47} receiveShadow>
            <planeGeometry args={[5, 5]} />
            <shadowMaterial transparent opacity={0.13} />
          </mesh>
          <CameraRig view={view} productId={productId} />
          <Suspense fallback={null}>{children}</Suspense>
        </Canvas>
        <SceneLoading />
      </SceneGuard>
    </div>
  );
}
