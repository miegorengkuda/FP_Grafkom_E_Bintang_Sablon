import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { BlendFunction } from "postprocessing";

export interface GlowProps {
  /**
   * Whether the bloom pass runs. The caller only enables it in night mode
   * and only when the active design uses glow ink.
   */
  readonly active: boolean;
}

/**
 * Additive bloom for glow-in-the-dark ink. The luminance threshold sits above
 * 1, so only emitters whose emissive intensity pushed them past white bloom:
 * lit fabric and non-glow inks never bleed into the effect.
 */
export function Glow({ active }: GlowProps) {
  if (!active) {
    return null;
  }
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
