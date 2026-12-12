import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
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
import { buildGarmentPanels, registerGarmentPanels } from "./uv-panels";
import { ZonePrintLayer } from "./uv-print";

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
  const panels = useMemo(
    () => buildGarmentPanels(prepared.root, productId, sizeId),
    [prepared, productId, sizeId],
  );
  const printLayerRef = useRef<ZonePrintLayer | null>(null);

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

  // Direct UV mapping: one composited canvas per printable zone is sampled
  // through the baked GLB UVs, so front and back panels never share a print.
  useLayoutEffect(() => {
    const layer = new ZonePrintLayer(prepared.root, productId, panels);
    printLayerRef.current = layer;
    return () => {
      layer.dispose();
      printLayerRef.current = null;
    };
  }, [prepared, productId, panels]);

  useLayoutEffect(() => {
    printLayerRef.current?.update({
      colorId,
      fabricId,
      designs: designs ?? {},
      glow,
    });
    // `panels` and `textures` recreate/refresh the materials this layer owns,
    // so the layer has to re-apply its canvas map after those commits.
  }, [colorId, fabricId, designs, glow, panels, textures]);

  useLayoutEffect(() => {
    registerGarmentPanels(panels);
  }, [panels]);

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
    </group>
  );
}
