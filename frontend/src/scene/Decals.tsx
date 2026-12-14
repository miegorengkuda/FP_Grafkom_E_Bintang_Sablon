import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { inkById } from "../data/inks";
import { zoneMeshNames } from "../data/models";
import { zonesForProduct, type ZoneId } from "../data/zones";
import type { ProductId } from "../data/products";
import type { DesignPlacement } from "../state/config";
import { projectDecals } from "./decal";
import { inkVisual } from "./ink-profiles";

export interface DecalsProps {
  /** Prepared (cloned) garment scene the decals are projected onto. */
  readonly model: THREE.Object3D;
  readonly productId: ProductId;
  readonly designs: Readonly<Partial<Record<ZoneId, DesignPlacement>>>;
  /** Enables the ink glow response. Driven by the night mode in M4. */
  readonly glow?: boolean;
}

/** Renders every printed design of the garment as decals. */
export function Decals({ model, productId, designs, glow = false }: DecalsProps) {
  return (
    <>
      {zonesForProduct(productId).map((zone) => {
        const design = designs[zone.id];
        return design ? (
          <ZoneDecal
            key={`${zone.id}:${design.id}`}
            model={model}
            productId={productId}
            zone={zone.id}
            design={design}
            glow={glow}
          />
        ) : null;
      })}
    </>
  );
}

interface ZoneDecalProps {
  readonly model: THREE.Object3D;
  readonly productId: ProductId;
  readonly zone: ZoneId;
  readonly design: DesignPlacement;
  readonly glow: boolean;
}

function ZoneDecal({ model, productId, zone, design, glow }: ZoneDecalProps) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let active = true;
    const loaded = new THREE.TextureLoader().load(
      design.image,
      () => {
        loaded.colorSpace = THREE.SRGBColorSpace;
        if (active) {
          setTexture(loaded);
        }
      },
      undefined,
      () => {
        // Unreadable artwork: render no decal instead of crashing the canvas.
      },
    );
    return () => {
      active = false;
      loaded.dispose();
    };
  }, [design.image]);

  const geometries = useMemo(() => {
    if (!texture) {
      return [];
    }
    const image = texture.image as { width?: number; height?: number } | undefined;
    const width = image?.width ?? 1;
    const height = image?.height ?? 1;
    const aspect = height > 0 ? width / height : 1;
    return projectDecals(
      model,
      {
        zone,
        x: design.x,
        y: design.y,
        scale: design.scale,
        rotation: design.rotation,
        aspect: Number.isFinite(aspect) ? aspect : 1,
        targetMeshes: zoneMeshNames(productId, zone),
      },
    );
  }, [model, texture, productId, zone, design.x, design.y, design.scale, design.rotation]);

  useEffect(
    () => () => {
      for (const geometry of geometries) {
        geometry.dispose();
      }
    },
    [geometries],
  );

  if (!texture) {
    return null;
  }

  const ink = inkById(design.inkId);
  const visual = inkVisual(design.inkId);
  const glowOn = glow && ink.glowsInTheDark;
  const side = zone === "back" ? -1 : 1;

  return (
    <>
      {geometries.map((geometry, index) => (
        <mesh key={index} geometry={geometry} position-z={side * visual.lift}>
          <meshPhysicalMaterial
            map={texture}
            transparent
            alphaTest={0.12}
            polygonOffset
            polygonOffsetFactor={-3}
            roughness={ink.roughness}
            metalness={visual.metalness}
            clearcoat={visual.clearcoat}
            clearcoatRoughness={visual.clearcoatRoughness}
            bumpMap={ink.bumpScale > 0 ? texture : null}
            bumpScale={ink.bumpScale}
            emissive={glowOn ? visual.glowColor : "#000000"}
            emissiveMap={glowOn ? texture : null}
            emissiveIntensity={glowOn ? visual.glowIntensity : 0}
            toneMapped={!glowOn}
          />
        </mesh>
      ))}
    </>
  );
}
