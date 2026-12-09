import { useEffect, useState } from "react";
import { Environment, Lightformer } from "@react-three/drei";
import {
  hdriPath,
  resolveEnvironmentSource,
  type EnvironmentSource,
} from "./environment-assets";
import type { SceneMode } from "./lighting-profiles";

export interface EnvironmentSourceProps {
  readonly mode: SceneMode;
  readonly source: EnvironmentSource;
  readonly intensity: number;
}

const availabilityCache = new Map<string, Promise<boolean>>();

/** HEAD-check an HDRI once per page lifetime. Missing assets fall back quietly. */
function isAssetAvailable(url: string): Promise<boolean> {
  let pending = availabilityCache.get(url);
  if (!pending) {
    pending = fetch(url, { method: "HEAD" })
      .then((response) => response.ok)
      .catch(() => false);
    availabilityCache.set(url, pending);
  }
  return pending;
}

/**
 * Runtime environment selector. M5 assets are loaded when present; until
 * then, the procedural studio remains the deterministic fallback.
 */
export function EnvironmentSource({
  mode,
  source,
  intensity,
}: EnvironmentSourceProps) {
  const path = hdriPath(mode);
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (source === "procedural") {
      return;
    }
    let active = true;
    void isAssetAvailable(path).then((next) => {
      if (active) {
        setAvailable(next);
      }
    });
    return () => {
      active = false;
    };
  }, [path, source]);

  const resolved =
    source === "procedural"
      ? "procedural"
      : resolveEnvironmentSource(source, available);

  if (resolved === "hdri") {
    return (
      <Environment
        files={path}
        environmentIntensity={intensity}
        background={false}
      />
    );
  }

  return (
    <Environment
      resolution={128}
      frames={1}
      environmentIntensity={intensity}
      background={false}
    >
      <Lightformer
        intensity={2}
        position={[0, 5, 0]}
        rotation-x={Math.PI / 2}
        scale={[10, 10, 1]}
      />
      <Lightformer
        intensity={1.5}
        position={[-4, 1, 1]}
        rotation-y={Math.PI / 2}
        scale={[6, 2, 1]}
      />
      <Lightformer
        intensity={1}
        position={[4, 1, 1]}
        rotation-y={-Math.PI / 2}
        scale={[6, 2, 1]}
      />
    </Environment>
  );
}
