import {
  forwardRef,
  lazy,
  Suspense,
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Canvas } from "@react-three/fiber";
import type * as THREE from "three";
import type { ProductId } from "../data/products";
import type { SizeId } from "../data/sizes";
import { CameraRig, type CameraView } from "./camera";
import {
  cameraPositionForView,
  cameraTargetY,
} from "./camera-presets";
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
import {
  hideMockupExcludedObjects,
  mockupCapturePixelRatio,
} from "./mockup-capture";
import { DEVICE_PIXEL_RATIO_RANGE } from "./performance";

// The postprocessing stack is only needed for glow previews, so it stays out
// of the initial bundle until a night scene with glow ink is opened.
const Glow = lazy(() =>
  import("./glow").then((module) => ({ default: module.Glow })),
);

export type MockupAngle = "front" | "back" | "left" | "right";

export type MockupAngles = Record<MockupAngle, string>;

export interface ViewerHandle {
  /** Capture the garment from all four production angles. */
  captureMockupAngles(): Promise<MockupAngles>;
}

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
export const Viewer = forwardRef<ViewerHandle, ViewerProps>(function Viewer(
  {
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
  },
  ref,
) {
  const [localSettings, setLocalSettings] =
    useState<SceneSettings>(DEFAULT_SCENE_SETTINGS);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.Camera | null>(null);
  const sceneSettings = settings ?? localSettings;
  const updateSettings = onSettingsChange ?? setLocalSettings;
  const glowActive = isGlowMode(mode) && glow;

  const captureMockupAngles = useCallback(async (): Promise<MockupAngles> => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) {
      throw new Error("Pratinjau 3D belum siap.");
    }

    const canvas = renderer.domElement;
    const originalPixelRatio = renderer.getPixelRatio();
    const logicalWidth =
      canvas.clientWidth > 0
        ? canvas.clientWidth
        : canvas.width / Math.max(originalPixelRatio, 1);
    const logicalHeight =
      canvas.clientHeight > 0
        ? canvas.clientHeight
        : canvas.height / Math.max(originalPixelRatio, 1);
    const aspect =
      logicalHeight > 0 ? logicalWidth / logicalHeight : 1;
    const capturePixelRatio = mockupCapturePixelRatio(
      originalPixelRatio,
      logicalWidth,
      logicalHeight,
    );
    const restoreExcludedObjects = hideMockupExcludedObjects(scene);
    const previousPosition = camera.position.clone();
    const previousQuaternion = camera.quaternion.clone();
    const previousUp = camera.up.clone();
    const targetY = cameraTargetY(productId);
    const result: MockupAngles = {
      front: "",
      back: "",
      left: "",
      right: "",
    };

    try {
      renderer.setPixelRatio(capturePixelRatio);
      for (const angle of ["front", "back", "left", "right"] as const) {
        const position = cameraPositionForView(angle, productId, aspect);
        camera.position.set(position.x, position.y, position.z);
        camera.lookAt(0, targetY, 0);
        camera.updateMatrixWorld(true);
        renderer.render(scene, camera);
        result[angle] = canvas.toDataURL("image/png");
      }
    } finally {
      restoreExcludedObjects();
      renderer.setPixelRatio(originalPixelRatio);
      camera.position.copy(previousPosition);
      camera.quaternion.copy(previousQuaternion);
      camera.up.copy(previousUp);
      camera.updateMatrixWorld(true);
      renderer.render(scene, camera);
    }
    return result;
  }, [productId]);

  useImperativeHandle(
    ref,
    () => ({
      captureMockupAngles,
    }),
    [captureMockupAngles],
  );

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <SceneGuard>
        <Canvas
          shadows="percentage"
          dpr={DEVICE_PIXEL_RATIO_RANGE}
          camera={{ fov: 35, near: 0.01, far: 20, position: [0, 0.05, 2] }}
          gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
          onCreated={({ gl, scene, camera }) => {
            rendererRef.current = gl;
            sceneRef.current = scene;
            cameraRef.current = camera;
            onCanvasReady?.(gl.domElement);
          }}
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
});
