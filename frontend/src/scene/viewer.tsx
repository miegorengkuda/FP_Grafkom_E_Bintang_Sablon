import { Suspense, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";

export interface ViewerProps {
  readonly children?: ReactNode;
}

/**
 * Typed replacement for the legacy `Viewer.jsx` canvas.
 *
 * Deliberately small: it owns the render surface, the base lights and a
 * shadow-catching ground plane. Garment, decal and camera wiring land in the
 * following commits, and M7 mounts this inside the studio shell.
 */
export function Viewer({ children }: ViewerProps) {
  return (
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
      <Suspense fallback={null}>{children}</Suspense>
    </Canvas>
  );
}
