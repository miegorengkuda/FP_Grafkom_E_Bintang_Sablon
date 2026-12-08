import { useEffect, useLayoutEffect, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { SIZE_IDS } from "../data/sizes";
import type { SizeId } from "../data/sizes";
import type { ProductId } from "../data/products";
import type { ColorId } from "../data/colors";
import type { FabricId } from "../data/fabrics";
import { applyFabricFinish, garmentUrl, prepareGarment } from "./garment";

export interface GarmentProps {
  readonly productId: ProductId;
  readonly sizeId: SizeId;
  readonly colorId: ColorId;
  readonly fabricId: FabricId;
}

/**
 * Renders the baked per-size GLB exactly as authored. No runtime scale is
 * applied: picking a different size loads a different file instead.
 */
export function Garment({ productId, sizeId, colorId, fabricId }: GarmentProps) {
  const url = garmentUrl(productId, sizeId);
  const gltf = useGLTF(url);

  const prepared = useMemo(() => prepareGarment(gltf.scene), [gltf.scene]);

  useLayoutEffect(() => {
    applyFabricFinish(prepared.root, {
      colorId,
      fabricId,
      weave: prepared.weave,
    });
  }, [prepared, colorId, fabricId]);

  useEffect(() => () => prepared.dispose(), [prepared]);

  // Preload the remaining sizes of this garment so switching sizes is instant.
  useEffect(() => {
    for (const next of SIZE_IDS) {
      if (next !== sizeId) {
        useGLTF.preload(garmentUrl(productId, next));
      }
    }
  }, [productId, sizeId]);

  return <primitive object={prepared.root} />;
}
