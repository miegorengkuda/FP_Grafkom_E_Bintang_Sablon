import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useGLTF } from "@react-three/drei";
import type { ProductId } from "../data/products";
import type { SizeId } from "../data/sizes";
import { MANNEQUIN_PATHS } from "./environment-assets";
import { mannequinFitFor } from "./mannequin-fit";
import { cloneForScene } from "./glb-utils";
import { MOCKUP_EXCLUDED_OBJECT_FLAG } from "./mockup-capture";

export interface MannequinProps {
  readonly productId: ProductId;
  readonly sizeId: SizeId;
  readonly visible?: boolean;
  /** Overlays a conservative bust shell to inspect clipping risk. */
  readonly debug?: boolean;
}

/**
 * M5 display bust and stand. The bust is authored around the T-shirt-M frame;
 * only its horizontal proportions vary by selected size. The stand remains
 * unscaled so its floor anchor stays fixed.
 */
export function Mannequin(props: MannequinProps) {
  if (!props.visible) {
    return null;
  }
  return <MannequinModel {...props} visible={true} />;
}

function MannequinModel({
  productId,
  sizeId,
  debug = false,
}: MannequinProps) {
  const fit = useMemo(
    () => mannequinFitFor(productId, sizeId),
    [productId, sizeId],
  );
  const { scene: bustScene } = useGLTF(MANNEQUIN_PATHS.bust);
  const { scene: standScene } = useGLTF(MANNEQUIN_PATHS.stand);

  const bust = useMemo(() => cloneForScene(bustScene), [bustScene]);
  const stand = useMemo(
    () => cloneForScene(standScene, { castShadow: true, receiveShadow: true }),
    [standScene],
  );

  const shellColor = fit.clippingRisk === "watch" ? "#d97757" : "#78a08e";
  const debugBust = useMemo(() => {
    const clone = bustScene.clone(true);
    const material = new THREE.MeshBasicMaterial({
      color: shellColor,
      wireframe: true,
      transparent: true,
      opacity: 0.72,
      depthTest: true,
    });
    clone.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.material = material;
        object.castShadow = false;
        object.receiveShadow = false;
      }
    });
    return { object: clone, material };
  }, [bustScene, shellColor]);

  useEffect(() => () => debugBust.material.dispose(), [debugBust.material]);

  return (
    <group userData={{ [MOCKUP_EXCLUDED_OBJECT_FLAG]: true }}>
      {/* Keep the M5 neck anchor fixed; scale only width and depth. */}
      <group scale={[fit.width * 0.90, 0.85, fit.depth * 0.9]}>
        <primitive object={bust} />
        {debug ? (
          <primitive
            object={debugBust.object}
            scale={[1.035, 1.01, 1.035]}
          />
        ) : null}
      </group>
      <primitive object={stand} />
    </group>
  );
}
