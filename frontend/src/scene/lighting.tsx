import {
  lightingProfile,
  type LightingProfile,
  type SceneMode,
} from "./lighting-profiles";
import { EnvironmentSource } from "./environment-source";
import type { EnvironmentSource as EnvironmentSourceMode } from "./environment-assets";
import { SCENE_FLOOR_Y } from "./scene-layout";
import { StudioLights } from "./WardrobeRoom";

export interface LightingProps {
  readonly mode: SceneMode;
  readonly profile?: LightingProfile;
  /** `auto` uses HDRI when present and procedural lighting otherwise. */
  readonly environmentSource?: EnvironmentSourceMode;
  /** Turn the complete lighting rig off for the temporary diagnostic toggle. */
  readonly enabled?: boolean;
  readonly room?: boolean;
}

/**
 * Studio lights plus the M5 day/night HDRI. `auto` still falls back to a
 * procedural environment when an HDRI file is unavailable.
 */
export function Lighting({
  mode,
  profile = lightingProfile(mode),
  environmentSource = "auto",
  enabled = true,
  room = false,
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
      {room ? (
        <StudioLights mode={mode} />
      ) : (
        <>
          <directionalLight
            castShadow
            position={profile.keyPosition}
            intensity={profile.keyIntensity}
            color={profile.keyColor}
            shadow-mapSize={[1024, 1024]}
            shadow-camera-left={-1}
            shadow-camera-right={1}
            shadow-camera-top={1}
            shadow-camera-bottom={-1.35}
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
          <mesh rotation-x={-Math.PI / 2} position-y={SCENE_FLOOR_Y} receiveShadow>
            <planeGeometry args={[5, 5]} />
            <shadowMaterial transparent opacity={profile.groundOpacity} />
          </mesh>
        </>
      )}
    </>
  );
}
