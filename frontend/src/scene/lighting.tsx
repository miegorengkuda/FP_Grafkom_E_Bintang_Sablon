import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  lightingProfile,
  type LightingProfile,
  type SceneMode,
} from "./lighting-profiles";

export interface LightingProps {
  readonly mode: SceneMode;
  readonly profile?: LightingProfile;
}

/**
 * Studio lights plus a procedurally generated environment map. The map is
 * built from `RoomEnvironment` through `PMREMGenerator`, so no HDRI asset is
 * needed yet; M5 can swap the source without touching the lights.
 */
export function Lighting({ mode, profile = lightingProfile(mode) }: LightingProps) {
  const gl = useThree((state) => state.gl);

  const environment = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const target = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    return target.texture;
  }, [gl]);

  useEffect(() => () => environment.dispose(), [environment]);

  return (
    <>
      <Environment
        map={environment}
        environmentIntensity={profile.environmentIntensity}
        background={false}
      />
      <ambientLight intensity={profile.ambientIntensity} color={profile.ambientColor} />
      <directionalLight
        castShadow
        position={profile.keyPosition}
        intensity={profile.keyIntensity}
        color={profile.keyColor}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-1}
        shadow-camera-right={1}
        shadow-camera-top={1}
        shadow-camera-bottom={-1}
        shadow-normalBias={0.004}
      />
      <directionalLight
        position={profile.fillPosition}
        intensity={profile.fillIntensity}
        color={profile.fillColor}
      />
      <directionalLight
        position={profile.rimPosition}
        intensity={profile.rimIntensity}
        color={profile.rimColor}
      />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.47} receiveShadow>
        <planeGeometry args={[5, 5]} />
        <shadowMaterial transparent opacity={profile.groundOpacity} />
      </mesh>
    </>
  );
}
