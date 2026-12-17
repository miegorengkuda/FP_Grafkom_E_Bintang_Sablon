import { useEffect, useState } from "react";
import { Environment, Lightformer } from "@react-three/drei";
import {
  hdriPath,
  isHdriMagic,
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

/** Check the first bytes of the file, not just the HTTP status. */
async function isHdriPayload(response: Response): Promise<boolean> {
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (contentType.includes("text/html")) {
    return false;
  }
  const body = response.body;
  if (!body) {
    return false;
  }
  const reader = body.getReader();
  try {
    const { value } = await reader.read();
    if (!value) {
      return false;
    }
    return isHdriMagic(new TextDecoder().decode(value.slice(0, 16)));
  } finally {
    void reader.cancel().catch(() => undefined);
  }
}

/**
 * Probe an HDRI once per page lifetime. Missing assets, SPA fallbacks and
 * corrupted files all resolve to `false` so the scene falls back quietly.
 */
function isAssetAvailable(url: string): Promise<boolean> {
  let pending = availabilityCache.get(url);
  if (!pending) {
    pending = fetch(url, { headers: { Range: "bytes=0-15" } })
      .then((response) => (response.ok ? isHdriPayload(response) : false))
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
