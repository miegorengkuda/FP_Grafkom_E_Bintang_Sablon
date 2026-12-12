import { lazy, Suspense, useState, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import type { ProductId } from "../data/products";
import type { SizeId } from "../data/sizes";
import { CameraRig, type CameraView } from "./camera";
import { SceneGuard, SceneLoading } from "./failure";
import { Lighting } from "./lighting";
import { Mannequin } from "./Mannequin";
import { WardrobeRoom } from "./WardrobeRoom";
import { SceneSettingsPanel } from "./SceneSettingsPanel";
import {
  DEFAULT_SCENE_SETTINGS,
  type SceneSettings,
} from "./scene-settings";
import { isGlowMode, type SceneMode } from "./lighting-profiles";
import { DEVICE_PIXEL_RATIO_RANGE } from "./performance";

// The postprocessing stack is only needed for glow previews, so it stays out
// of the initial bundle until a night scene with glow ink is opened.
const Glow = lazy(() =>
  import("./glow").then((module) => ({ default: module.Glow })),
);

export interface ViewerProps {
  readonly children?: ReactNode;
  /** Which side of the garment faces the camera. Defaults to `front`. */
  readonly view?: CameraView;
  /** Product being shown; positions the target and pulls the camera back for bulky garments. */
  readonly productId?: ProductId;
  /** Size used by the temporary mannequin until M5 GLBs land. */
  readonly sizeId?: SizeId;
  /** Daylight catalogue view or the dark glow preview. Defaults to `day`. */
  readonly mode?: SceneMode;
  /** True when a placed design uses glow ink and may bloom at night. */
  readonly glow?: boolean;
  /** Controlled scene settings. Omit to let the viewer own them. */
  readonly settings?: SceneSettings;
  /** Called when the viewer changes its scene settings. */
  readonly onSettingsChange?: (next: SceneSettings) => void;
  /** Called once the WebGL canvas exists, for cart thumbnails. */
  readonly onCanvasReady?: (canvas: HTMLCanvasElement) => void;
  /** Shows the temporary M6 debug panel. Defaults to development builds only. */
  readonly showSettingsPanel?: boolean;
}

/**
 * Typed replacement for the legacy `Viewer.jsx` canvas.
 *
 * Deliberately small: it owns the render surface, the day/night lighting rig,
 * and the front/back camera. Garment, decal and failure-state wiring live in
 * the modules it composes.
 */
export function Viewer({
  children,
  view = "front",
  productId = "tshirt",
  sizeId = "M",
  mode = "day",
  glow = false,
  settings,
  onSettingsChange,
  onCanvasReady,
  showSettingsPanel = import.meta.env.DEV,
}: ViewerProps) {
  const [localSettings, setLocalSettings] =
    useState<SceneSettings>(DEFAULT_SCENE_SETTINGS);
  const sceneSettings = settings ?? localSettings;
  const updateSettings = onSettingsChange ?? setLocalSettings;
  const glowActive = isGlowMode(mode) && glow;

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <SceneGuard>
        <Canvas
          shadows="percentage"
          dpr={DEVICE_PIXEL_RATIO_RANGE}
          camera={{ fov: 35, near: 0.01, far: 20, position: [0, 0.05, 2] }}
          gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
          onCreated={({ gl }) => onCanvasReady?.(gl.domElement)}
        >
          <Suspense fallback={null}>
            <Lighting
              mode={mode}
              enabled={sceneSettings.lighting}
              environmentSource={sceneSettings.environment}
              room={sceneSettings.wardrobe}
            />
            <WardrobeRoom visible={sceneSettings.wardrobe} mode={mode} lighting={sceneSettings.lighting} />
            <Mannequin
              productId={productId}
              sizeId={sizeId}
              visible={sceneSettings.mannequin}
              debug={sceneSettings.clippingGuard}
            />
            {children}
          </Suspense>
          <CameraRig view={view} productId={productId} />
          {glowActive ? (
            <Suspense fallback={null}>
              <Glow />
            </Suspense>
          ) : null}
        </Canvas>
        {showSettingsPanel ? (
          <SceneSettingsPanel
            settings={sceneSettings}
            onChange={updateSettings}
          />
        ) : null}
        <SceneLoading />
      </SceneGuard>
    </div>
  );
}
