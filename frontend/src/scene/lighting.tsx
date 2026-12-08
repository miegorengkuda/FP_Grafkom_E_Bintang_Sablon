import {
  lightingProfile,
  type LightingProfile,
  type SceneMode,
} from "./lighting-profiles";
import { EnvironmentSource } from "./environment-source";
import type { EnvironmentSource as EnvironmentSourceMode } from "./environment-assets";

export interface LightingProps {
  readonly mode: SceneMode;
  readonly profile?: LightingProfile;
  /** `auto` uses HDRI when present and procedural lighting otherwise. */
  readonly environmentSource?: EnvironmentSourceMode;
  /** Turn the complete lighting rig off for the temporary diagnostic toggle. */
  readonly enabled?: boolean;
}

/**
 * Studio lights plus a procedurally generated environment map. Lightformers
 * are rendered once into a PMREM map, so no HDRI asset is needed yet; M5 can
 * swap the source without touching the lights. Drei owns and disposes the
 * render target and every geometry and material used by the lightformers.
 */
export function Lighting({
  mode,
  profile = lightingProfile(mode),
  environmentSource = "auto",
  enabled = true,
}: LightingProps) {
  if (!enabled) {
    return null;
  }

  return (
    <>
      <EnvironmentSource
        mode={mode}
        source={environmentSource}
        intensity={profile.environmentIntensity}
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
