import { useRef, useState } from "react";
import type { CameraView } from "../scene/camera";
import type { SceneMode } from "../scene/lighting-profiles";
import {
  DEFAULT_SCENE_SETTINGS,
  type SceneSettings,
} from "../scene/scene-settings";
import { normalizeQuantity } from "../state/config";
import { formatIDR, unitPrice } from "../state/pricing";
import { captureThumbnail } from "../lib/image";
import { DesignPanel } from "./DesignPanel";
import { GarmentPanel } from "./GarmentPanel";
import { PrintPanel } from "./PrintPanel";
import { QuantityField } from "./QuantityField";
import type { Route } from "./routing";
import { SceneSettingsSection } from "./SceneSettingsSection";
import { Stage } from "./Stage";
import type { StudioApi } from "./useStudio";

type StudioTab = "pakaian" | "desain" | "sablon" | "tampilan";

const TABS: readonly { readonly id: StudioTab; readonly label: string }[] = [
  { id: "pakaian", label: "Pakaian" },
  { id: "desain", label: "Desain" },
  { id: "sablon", label: "Sablon" },
  { id: "tampilan", label: "Tampilan" },
];

export interface StudioPageProps {
  readonly studio: StudioApi;
  readonly onNavigate: (route: Route) => void;
}

export function StudioPage({ studio, onNavigate }: StudioPageProps) {
  const [view, setView] = useState<CameraView>("front");
  const [mode, setMode] = useState<SceneMode>("day");
  const [tab, setTab] = useState<StudioTab>("pakaian");
  const [sceneSettings, setSceneSettings] = useState<SceneSettings>(
    DEFAULT_SCENE_SETTINGS,
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const config = studio.draft.config;
  const subtotal = unitPrice(config) * config.quantity;

  const handleAdd = () => {
    if (studio.addToCart(captureThumbnail(canvasRef.current))) {
      onNavigate("keranjang");
    }
  };

  return (
    <div className="studio">
      <Stage
        config={config}
        view={view}
        mode={mode}
        onViewChange={setView}
        onModeChange={setMode}
        settings={sceneSettings}
        onSettingsChange={setSceneSettings}
        onCanvasReady={(canvas) => {
          canvasRef.current = canvas;
        }}
      />

      <aside className="studio__panel" aria-label="Panel konfigurasi">
        <div className="tabs" role="tablist" aria-label="Panel konfigurasi">
          {TABS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              id={`tab-${entry.id}`}
              aria-selected={tab === entry.id}
              aria-controls={`panel-${entry.id}`}
              onClick={() => setTab(entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </div>

        {TABS.map((entry) => (
          <div
            key={entry.id}
            className="panel-body"
            role="tabpanel"
            id={`panel-${entry.id}`}
            aria-labelledby={`tab-${entry.id}`}
            hidden={tab !== entry.id}
          >
            {entry.id === "pakaian" ? (
              <GarmentPanel
                config={config}
                onChange={studio.updateConfig}
              />
            ) : null}
            {entry.id === "desain" ? (
              <DesignPanel
                config={config}
                onPlace={studio.placeDesign}
                onPatch={studio.patchDesign}
                onRemove={studio.removeDesign}
                onViewChange={setView}
              />
            ) : null}
            {entry.id === "sablon" ? (
              <PrintPanel
                config={config}
                onInkChange={studio.setInk}
                onOpenDesign={() => setTab("desain")}
              />
            ) : null}
            {entry.id === "tampilan" ? (
              <SceneSettingsSection
                settings={sceneSettings}
                onChange={setSceneSettings}
              />
            ) : null}
          </div>
        ))}

        <div className="buy">
          <div className="buy__row">
            <QuantityField
              value={config.quantity}
              onChange={(quantity) =>
                studio.updateConfig({ quantity: normalizeQuantity(quantity) })
              }
            />
            <div>
              <small>SUBTOTAL</small>
              <strong>{formatIDR(subtotal)}</strong>
            </div>
          </div>
          <button className="primary" type="button" onClick={handleAdd}>
            {studio.editing ? "Simpan perubahan" : "Tambah ke keranjang"}{" "}
            <span>→</span>
          </button>
          {studio.editing ? (
            <button className="ghost" type="button" onClick={studio.cancelEdit}>
              Batal edit
            </button>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
