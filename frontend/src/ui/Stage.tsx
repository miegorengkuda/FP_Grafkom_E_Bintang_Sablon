import { PRODUCTS, productById } from "../data";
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
  readonly onViewChange: (view: CameraView) => void;
  readonly onModeChange: (mode: SceneMode) => void;
  readonly settings: SceneSettings;
  readonly onSettingsChange: (next: SceneSettings) => void;
  readonly onCanvasReady?: (canvas: HTMLCanvasElement) => void;
}

/** 3D stage plus the day/night and front/back chrome around it. */
export function Stage({
  config,
  view,
  mode,
  onViewChange,
  onModeChange,
  settings,
  onSettingsChange,
  onCanvasReady,
}: StageProps) {
  const product = productById(config.productId);
  const index = PRODUCTS.findIndex((entry) => entry.id === config.productId) + 1;
  // Garment and Decals react to this prop directly, so it has to be gated by
  // the scene mode here and not only inside the Viewer bloom switch.
  const glow = mode === "night" && hasGlowInk(config);

  return (
    <section
      className={mode === "night" ? "stage stage--night" : "stage"}
      aria-label="Pratinjau 3D"
    >
      <div className="stage__head">
        <small>
          BS / {String(index).padStart(2, "0")}
        </small>
        <div className="segmented" role="group" aria-label="Pencahayaan">
          <button
            type="button"
            aria-pressed={mode === "day"}
            onClick={() => onModeChange("day")}
          >
            ☼ Pagi
          </button>
          <button
            type="button"
            aria-pressed={mode === "night"}
            onClick={() => onModeChange("night")}
          >
            ☾ Malam
          </button>
        </div>
      </div>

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

      <div className="stage__foot">
        <div>
          <small>MODEL AKTIF</small>
          <h2>{product.label}</h2>
        </div>
        <div className="segmented" role="group" aria-label="Sisi pakaian">
          <button
            type="button"
            aria-pressed={view === "front"}
            onClick={() => onViewChange("front")}
          >
            Depan
          </button>
          <button
            type="button"
            aria-pressed={view === "back"}
            onClick={() => onViewChange("back")}
          >
            Belakang
          </button>
        </div>
      </div>

      <p className="stage__hint">
        Seret untuk memutar · Gulir atau cubit untuk zoom
      </p>
    </section>
  );
}
