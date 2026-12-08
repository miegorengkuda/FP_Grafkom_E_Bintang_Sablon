import { Environment, Lightformer } from "@react-three/drei";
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
 * Studio lights plus a procedurally generated environment map. Lightformers
 * are rendered once into a PMREM map, so no HDRI asset is needed yet; M5 can
 * swap the source without touching the lights. Drei owns and disposes the
 * render target and every geometry and material used by the lightformers.
 */
export function Lighting({ mode, profile = lightingProfile(mode) }: LightingProps) {
  return (
    <>
      <Environment
        resolution={128}
        frames={1}
        environmentIntensity={profile.environmentIntensity}
        background={false}
      >
        <Lightformer
          intensity={2}
          position={[0, 5, 0]}
          rotation-x={Math.PI / 2}
          scale={[10, 10, 1]}
        />
        <Lightformer
          intensity={1.5}
          position={[-4, 1, 1]}
          rotation-y={Math.PI / 2}
          scale={[6, 2, 1]}
        />
        <Lightformer
          intensity={1}
          position={[4, 1, 1]}
          rotation-y={-Math.PI / 2}
          scale={[6, 2, 1]}
        />
      </Environment>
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
