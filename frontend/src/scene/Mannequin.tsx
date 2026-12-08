import { useMemo } from "react";
import type { ProductId } from "../data/products";
import type { SizeId } from "../data/sizes";
import { mannequinFitFor } from "./mannequin-fit";

export interface MannequinProps {
  readonly productId: ProductId;
  readonly sizeId: SizeId;
  readonly visible?: boolean;
  /** Shows a conservative fit shell so collar/sleeve clipping can be judged. */
  readonly debug?: boolean;
}

/**
 * Temporary bust-form proxy used until the M5 mannequin lands. It is made
 * from primitives, has no licensing or asset-pipeline concerns, and keeps the
 * integration ready for a GLB replacement without changing call sites.
 */
export function Mannequin({
  productId,
  sizeId,
  visible = true,
  debug = false,
}: MannequinProps) {
  const fit = useMemo(
    () => mannequinFitFor(productId, sizeId),
    [productId, sizeId],
  );

  if (!visible) {
    return null;
  }

  const shellColor = fit.clippingRisk === "watch" ? "#d97757" : "#78a08e";

  return (
    <group scale={[fit.width, fit.height, fit.depth]} position-y={-0.08}>
      {/* Torso */}
      <mesh castShadow receiveShadow position={[0, 0.02, 0]} scale={[1, 1.28, 0.62]}>
        <capsuleGeometry args={[0.31, 0.58, 8, 24]} />
        <meshStandardMaterial color="#cfc8bb" roughness={0.72} metalness={0.02} />
      </mesh>

      {/* Neck base remains visible through the garment collar. */}
      <mesh castShadow position={[0, 0.73, 0]}>
        <cylinderGeometry args={[0.105, 0.125, 0.2, 24]} />
        <meshStandardMaterial color="#bdb5a8" roughness={0.78} metalness={0.02} />
      </mesh>

      {/* Shoulder caps remain visible through sleeve openings. */}
      <mesh castShadow position={[-0.38, 0.35, 0]} scale={[0.82, 0.48, 0.62]}>
        <sphereGeometry args={[0.18, 16, 12]} />
        <meshStandardMaterial color="#c7c0b3" roughness={0.76} />
      </mesh>
      <mesh castShadow position={[0.38, 0.35, 0]} scale={[0.82, 0.48, 0.62]}>
        <sphereGeometry args={[0.18, 16, 12]} />
        <meshStandardMaterial color="#c7c0b3" roughness={0.76} />
      </mesh>

      {/* Stand is a primitive stand-in for the final M5 bust base. */}
      <mesh castShadow position={[0, -0.78, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 0.72, 12]} />
        <meshStandardMaterial color="#6f746f" roughness={0.38} metalness={0.7} />
      </mesh>
      <mesh position={[0, -1.13, 0]}>
        <cylinderGeometry args={[0.22, 0.28, 0.055, 24]} />
        <meshStandardMaterial color="#575b57" roughness={0.42} metalness={0.65} />
      </mesh>

      {debug ? (
        <mesh position={[0, 0.02, 0]} scale={[1.08, 1.34, 0.68]}>
          <capsuleGeometry args={[0.31, 0.58, 6, 12]} />
          <meshBasicMaterial
            color={shellColor}
            wireframe
            transparent
            opacity={0.72}
            depthTest
          />
        </mesh>
      ) : null}
    </group>
  );
}
