import { useState } from "react";
import type { CameraView } from "../scene/camera";
import type { SceneMode } from "../scene/lighting-profiles";
import { formatIDR, unitPrice } from "../state/pricing";
import type { Route } from "./routing";
import { Stage } from "./Stage";
import type { StudioApi } from "./useStudio";

export interface StudioPageProps {
  readonly studio: StudioApi;
  readonly onNavigate: (route: Route) => void;
}

export function StudioPage({ studio, onNavigate }: StudioPageProps) {
  const [view, setView] = useState<CameraView>("front");
  const [mode, setMode] = useState<SceneMode>("day");
  const config = studio.draft.config;

  return (
    <div className="studio">
      <Stage
        config={config}
        view={view}
        mode={mode}
        onViewChange={setView}
        onModeChange={setMode}
      />

      <aside className="studio__panel" aria-label="Panel konfigurasi">
        <h2>Konfigurasi</h2>
        <p className="note">
          Panel pakaian, desain, dan sablon sedang disiapkan.
        </p>
        <div className="buy">
          <div>
            <small>SUBTOTAL</small>
            <strong>{formatIDR(unitPrice(config) * config.quantity)}</strong>
          </div>
          <button
            className="primary"
            type="button"
            onClick={() => {
              if (studio.addToCart(null)) {
                onNavigate("keranjang");
              }
            }}
          >
            Tambah ke keranjang <span>→</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
