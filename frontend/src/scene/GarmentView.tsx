import { useEffect, useLayoutEffect, useMemo } from "react";
import { useGLTF, useTexture } from "@react-three/drei";
import { SIZE_IDS } from "../data/sizes";
import type { SizeId } from "../data/sizes";
import type { ProductId } from "../data/products";
import type { ColorId } from "../data/colors";
import type { FabricId } from "../data/fabrics";
import type { ZoneId } from "../data/zones";
import type { DesignPlacement } from "../state/config";
import { applyFabricFinish, garmentUrl, prepareGarment } from "./garment";
import {
  configureFabricTextureSet,
  fabricTexturePaths,
  fabricTextureSet,
} from "./fabric-materials";
import { Decals } from "./Decals";

export interface GarmentProps {
  readonly productId: ProductId;
  readonly sizeId: SizeId;
  readonly colorId: ColorId;
  readonly fabricId: FabricId;
  /** Designs per print zone; each is projected onto the final-size mesh. */
  readonly designs?: Readonly<Partial<Record<ZoneId, DesignPlacement>>>;
  /** Turns ink glow on. Driven by night mode once M4 lands. */
  readonly glow?: boolean;
}

/**
 * Renders the baked per-size GLB exactly as authored. No runtime scale is
 * applied: picking a different size loads a different file instead.
 */
export function Garment({
  productId,
  sizeId,
  colorId,
  fabricId,
  designs,
  glow = false,
}: GarmentProps) {
  const url = garmentUrl(productId, sizeId);
  const gltf = useGLTF(url);

  const prepared = useMemo(() => prepareGarment(gltf.scene), [gltf.scene]);

  // Baked 10 cm PBR tiles. useTexture caches these across garment instances.
  const texturePaths = useMemo(
    () => fabricTexturePaths(fabricId),
    [fabricId],
  );
  const paths = useMemo(
    () => [texturePaths.map, texturePaths.normal, texturePaths.roughness],
    [texturePaths],
  );
  const loadedTextures = useTexture(paths, configureFabricTextureSet);
  const textures = useMemo(
    () => fabricTextureSet(loadedTextures),
    [loadedTextures],
  );

  useLayoutEffect(() => {
    applyFabricFinish(prepared.root, {
      colorId,
      fabricId,
      textures,
    });
  }, [prepared, colorId, fabricId, textures]);

  useEffect(() => () => prepared.dispose(), [prepared]);

  // Preload the remaining sizes of this garment so switching sizes is instant.
  useEffect(() => {
    for (const next of SIZE_IDS) {
      if (next !== sizeId) {
        useGLTF.preload(garmentUrl(productId, next));
      }
    }
  }, [productId, sizeId]);

  return (
    <group>
      <primitive object={prepared.root} />
      {designs ? (
        <Decals
          model={prepared.root}
          productId={productId}
          designs={designs}
          glow={glow}
        />
      ) : null}
    </group>
  );
}
