import { Garment } from "../scene/GarmentView";
import type { CameraView } from "../scene/camera";
import type { SceneMode } from "../scene/lighting-profiles";
import type { SceneSettings } from "../scene/scene-settings";
import { Viewer } from "../scene/viewer";
import type { Config } from "../state/config";
import { hasGlowInk, renderableDesigns } from "../state/design";

export interface StageProps {
  readonly config: Config;
  readonly view: CameraView;
  readonly mode: SceneMode;
  readonly settings: SceneSettings;
  readonly onSettingsChange: (next: SceneSettings) => void;
  readonly onCanvasReady?: (canvas: HTMLCanvasElement) => void;
}

/**
 * The single live WebGL surface. All chrome (lighting, hints and zone chips)
 * is rendered by the workspace HUD so the same canvas can shrink into the
 * mini preview without remounting.
 */
export function Stage({
  config,
  view,
  mode,
  settings,
  onSettingsChange,
  onCanvasReady,
}: StageProps) {
  // Garment and Decals react to this prop directly, so it has to be gated by
  // the scene mode here and not only inside the Viewer bloom switch.
  const glow = mode === "night" && hasGlowInk(config);

  return (
    <section className="stage" aria-label="Pratinjau 3D">
      <div className="stage__viewport">
        <Viewer
          view={view}
          productId={config.productId}
          sizeId={config.sizeId}
          mode={mode}
          glow={glow}
          settings={settings}
          onSettingsChange={onSettingsChange}
          {...(onCanvasReady ? { onCanvasReady } : {})}
          showSettingsPanel={false}
        >
          <Garment
            productId={config.productId}
            sizeId={config.sizeId}
            colorId={config.colorId}
            fabricId={config.fabricId}
            designs={renderableDesigns(config)}
            glow={glow}
          />
        </Viewer>
      </div>
    </section>
  );
}
