import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { BlendFunction } from "postprocessing";

/**
 * Additive bloom for glow-in-the-dark ink. The luminance threshold sits above
 * 1, so only emitters whose emissive intensity pushed them past white bloom:
 * lit fabric and non-glow inks never bleed into the effect.
 *
 * The viewer only mounts this component in night mode with glow ink present,
 * which also keeps the lazy-loaded postprocessing chunk off other scenes.
 */
export function Glow() {
  return (
    <EffectComposer multisampling={0}>
      <Bloom
        mipmapBlur
        intensity={1.15}
        luminanceThreshold={1}
        luminanceSmoothing={0.2}
        blendFunction={BlendFunction.SCREEN}
      />
    </EffectComposer>
  );
}
