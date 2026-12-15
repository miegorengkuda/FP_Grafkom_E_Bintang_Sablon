import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  fabricById,
  productById,
  zonesForProduct,
  type ZoneId,
} from "../data";
import { captureThumbnail } from "../lib/image";
import type { CameraView } from "../scene/camera";
import type { ViewerHandle } from "../scene/viewer";
import type { SceneMode } from "../scene/lighting-profiles";
import {
  DEFAULT_SCENE_SETTINGS,
  type SceneSettings,
} from "../scene/scene-settings";
import { normalizeQuantity } from "../state/config";
import { zoneLayers } from "../state/design";
import {
  mockupConfigFingerprint,
  saveMockupSnapshots,
} from "../state/mockup-store";
import { formatIDR, unitPrice } from "../state/pricing";
import { AiLogoPanel } from "./AiLogoPanel";
import { DesignPanel } from "./DesignPanel";
import { GarmentPanel } from "./GarmentPanel";
import { PanelEditor2D } from "./PanelEditor2D";
import { PrintPanel } from "./PrintPanel";
import { QuantityField } from "./QuantityField";
import type { Route } from "./routing";
import { SceneSettingsSection } from "./SceneSettingsSection";
import { Stage } from "./Stage";
import type { StudioApi } from "./useStudio";

type WorkspaceMode = "overview" | "editor";
type ToolTab = "garment" | "upload" | "ai" | "print" | "scene";

interface ToolDefinition {
  readonly id: ToolTab;
  readonly label: string;
  readonly icon: ReactNode;
}

const TOOL_TABS: readonly ToolDefinition[] = [
  {
    id: "garment",
    label: "Pakaian",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 4 4 6l-2 5 3 1.5V20h14v-7.5L22 11l-2-5-4-2-2 2h-4L8 4Z" />
      </svg>
    ),
  },
  {
    id: "upload",
    label: "Unggah",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
      </svg>
    ),
  },
  {
    id: "ai",
    label: "AI Desain",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m12 3 1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3ZM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" />
      </svg>
    ),
  },
  {
    id: "print",
    label: "Sablon",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 8V4h10v4M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v6H7z" />
      </svg>
    ),
  },
  {
    id: "scene",
    label: "Tampilan",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" />
      </svg>
    ),
  },
];

export interface StudioPageProps {
  readonly studio: StudioApi;
  readonly onNavigate: (route: Route) => void;
}

export function StudioPage({ studio, onNavigate }: StudioPageProps) {
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>("overview");
  const [activeToolTab, setActiveToolTab] = useState<ToolTab>("garment");
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [requestedZone, setActiveZone] = useState<ZoneId>("front");
  const [view, setView] = useState<CameraView>("front");
  const [mode, setMode] = useState<SceneMode>("day");
  const [sceneSettings, setSceneSettings] = useState<SceneSettings>(
    DEFAULT_SCENE_SETTINGS,
  );
  const [isCapturing, setIsCapturing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewerRef = useRef<ViewerHandle | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);

  const config = studio.draft.config;
  const product = productById(config.productId);
  const fabric = fabricById(config.fabricId);
  const zones = useMemo(
    () => zonesForProduct(config.productId),
    [config.productId],
  );
  const activeZone = zones.some((zone) => zone.id === requestedZone)
    ? requestedZone
    : (zones[0]?.id ?? "front");
  const subtotal = unitPrice(config) * config.quantity;

  const closeDrawer = useCallback(() => {
    setIsDrawerOpen(false);
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(max-width: 767px)").matches
    ) {
      requestAnimationFrame(() => {
        document.getElementById(`studio-tab-${activeToolTab}`)?.focus();
      });
    }
  }, [activeToolTab]);

  const selectZone = (zone: ZoneId) => {
    setActiveZone(zone);
    studio.setActiveLayerId(null);
    setView(zone === "back" ? "back" : "front");
  };

  useEffect(() => {
    if (!isDrawerOpen) {
      return;
    }
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function" ||
      !window.matchMedia("(max-width: 767px)").matches
    ) {
      return;
    }

    const drawer = drawerRef.current;
    if (!drawer) {
      return;
    }

    const getFocusable = () =>
      Array.from(
        drawer.querySelectorAll<HTMLElement>(
          "button:not([disabled]), a[href], input:not([disabled]):not([hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
        ),
      ).filter((element) => element.getClientRects().length > 0);

    const frame = requestAnimationFrame(() => {
      getFocusable()[0]?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDrawer();
        return;
      }
      if (event.key !== "Tab") {
        return;
      }

      const focusable = getFocusable();
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        return;
      }

      const active = document.activeElement;
      const inside = active instanceof Node && drawer.contains(active);

      if (event.shiftKey) {
        if (!inside || active === first) {
          event.preventDefault();
          last.focus();
        }
        return;
      }

      if (!inside || active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isDrawerOpen, closeDrawer]);

  const handleAdd = async () => {
    if (isCapturing) {
      return;
    }
    const itemId = studio.addToCartWithId(captureThumbnail(canvasRef.current));
    if (!itemId) {
      return;
    }
    setIsCapturing(true);
    try {
      // Give the print texture one frame to settle before taking the
      // production snapshots, especially after a newly uploaded artwork.
      await new Promise<void>((resolve) => {
        globalThis.setTimeout(resolve, 500);
      });
      const angles = await viewerRef.current?.captureMockupAngles();
      if (angles) {
        await saveMockupSnapshots(
          itemId,
          angles,
          mockupConfigFingerprint(config),
        );
      }
    } catch {
      // Checkout mounts a hidden capture viewer if these snapshots are absent.
    } finally {
      setIsCapturing(false);
      onNavigate("keranjang");
    }
  };

  const handleToolClick = (tab: ToolTab) => {
    if (tab === activeToolTab) {
      setIsDrawerOpen((open) => !open);
      return;
    }
    setActiveToolTab(tab);
    setIsDrawerOpen(true);
  };

  const openZoneEditor = (zone: ZoneId) => {
    selectZone(zone);
    setActiveToolTab("print");
    setWorkspaceMode("editor");
  };

  const openDesignEditor = () => {
    setWorkspaceMode("editor");
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(max-width: 767px)").matches
    ) {
      closeDrawer();
    }
  };

  const stageSlotClass =
    workspaceMode === "overview"
      ? `stage-slot stage-slot--overview${mode === "night" ? " stage-slot--night" : ""}`
      : "stage-slot stage-slot--minipreview";

  const renderToolPanel = () => {
    switch (activeToolTab) {
      case "garment":
        return <GarmentPanel config={config} onChange={studio.updateConfig} />;
      case "upload":
        return (
          <DesignPanel
            config={config}
            activeZone={activeZone}
            onZoneChange={selectZone}
            onPlace={studio.addZoneLayer}
            onOpenEditor={openDesignEditor}
            assets={studio.assets}
            onSaveAsset={studio.saveAsset}
            onDeleteAsset={studio.deleteAsset}
          />
        );
      case "ai":
        return (
          <AiLogoPanel
            onApply={(image, prompt) => {
              const name = prompt || "Logo AI";
              studio.saveAsset({ image, name, source: "ai" });
              studio.addZoneLayer(activeZone, {
                image,
                name,
                source: "ai",
              });
              setView(activeZone === "back" ? "back" : "front");
            }}
          />
        );
      case "print":
        return (
          <PrintPanel
            config={config}
            onInkChange={studio.setInk}
            onLayerInkChange={studio.setLayerInk}
            onOpenDesign={() => {
              setActiveToolTab("upload");
              setIsDrawerOpen(true);
            }}
          />
        );
      case "scene":
        return (
          <SceneSettingsSection
            settings={sceneSettings}
            onChange={setSceneSettings}
          />
        );
    }
  };

  return (
    <div className="studio">
      <div className="studio-topbar">
        <div className="studio-topbar__product">
          <span className="studio-topbar__name">{product.label}</span>
          <span className="studio-topbar__meta">{fabric.label}</span>
        </div>

        <div className="studio-topbar__actions">
          <QuantityField
            compact
            value={config.quantity}
            onChange={(quantity) =>
              studio.updateConfig({ quantity: normalizeQuantity(quantity) })
            }
          />
          <span className="studio-topbar__subtotal">{formatIDR(subtotal)}</span>
          {studio.editing ? (
            <button
              className="studio-topbar__cancel"
              type="button"
              onClick={studio.cancelEdit}
            >
              Batal
            </button>
          ) : null}
          <button
            className="studio-cta"
            type="button"
            disabled={isCapturing}
            onClick={() => void handleAdd()}
          >
            <span className="studio-cta__full">
              {isCapturing
                ? "Menyiapkan mockup…"
                : studio.editing
                  ? "Simpan perubahan"
                  : "Tambah ke keranjang"}
            </span>
            <span className="studio-cta__short" aria-hidden="true">
              {studio.editing ? "Simpan" : "Tambah"}
            </span>
          </button>
        </div>
      </div>

      <div
        className={
          isDrawerOpen
            ? "studio-workspace"
            : "studio-workspace studio-workspace--drawer-closed"
        }
      >
        <nav
          className="studio-rail"
          role="tablist"
          aria-orientation="vertical"
          aria-label="Alat studio"
        >
          {TOOL_TABS.map((tool) => (
            <button
              key={tool.id}
              type="button"
              role="tab"
              id={`studio-tab-${tool.id}`}
              aria-selected={activeToolTab === tool.id}
              aria-controls="studio-drawer"
              aria-expanded={isDrawerOpen && activeToolTab === tool.id}
              onClick={() => handleToolClick(tool.id)}
            >
              {tool.icon}
              <span>{tool.label}</span>
            </button>
          ))}
        </nav>

        {isDrawerOpen ? (
          <div
            className="studio-drawer-backdrop"
            role="presentation"
            onClick={closeDrawer}
          />
        ) : null}

        <aside
          ref={drawerRef}
          className="studio-drawer"
          id="studio-drawer"
          role="tabpanel"
          aria-labelledby={`studio-tab-${activeToolTab}`}
          hidden={!isDrawerOpen}
        >
          <span className="studio-drawer__handle" aria-hidden="true" />
          <header className="studio-drawer__head">
            <span className="studio-drawer__eyebrow">Panel studio</span>
            <button
              className="studio-drawer__close"
              type="button"
              aria-label="Tutup panel"
              onClick={closeDrawer}
            >
              <span className="studio-drawer__close-text">Tutup</span>
              <span aria-hidden="true">×</span>
            </button>
          </header>
          <div className="studio-drawer__body">{renderToolPanel()}</div>
        </aside>

        <div className="studio-canvas-area">
          <div className={stageSlotClass}>
            <Stage
              config={config}
              view={view}
              mode={mode}
              settings={sceneSettings}
              onSettingsChange={setSceneSettings}
              onCanvasReady={(canvas) => {
                canvasRef.current = canvas;
              }}
              viewerRef={viewerRef}
            />

            {workspaceMode === "editor" ? (
              <button
                className="stage-mini-back"
                type="button"
                aria-label="Kembali ke tampilan 3D penuh"
                onClick={() => setWorkspaceMode("overview")}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
                </svg>
              </button>
            ) : null}
          </div>

          {workspaceMode === "overview" ? (
            <div className="studio-hud">
              <div
                className="studio-hud__lighting"
                role="group"
                aria-label="Pencahayaan studio"
              >
                <button
                  type="button"
                  aria-pressed={mode === "day"}
                  onClick={() => setMode("day")}
                >
                  Pagi
                </button>
                <button
                  type="button"
                  aria-pressed={mode === "night"}
                  onClick={() => setMode("night")}
                >
                  Malam
                </button>
              </div>

              <p className="studio-hud__hint">
                Seret untuk memutar · Gulir untuk zoom
              </p>

              <div
                className="studio-hud__zones"
                role="group"
                aria-label="Area sablon"
              >
                {zones.map((zone) => (
                  <button
                    key={zone.id}
                    type="button"
                    className="studio-hud__zone"
                    onClick={() => openZoneEditor(zone.id)}
                  >
                    <span>{zone.label}</span>
                    {zoneLayers(config.designs[zone.id]).length > 0 ? (
                      <span className="studio-hud__zone-dot" aria-hidden="true" />
                    ) : null}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {workspaceMode === "editor" ? (
            <PanelEditor2D
              config={config}
              activeZone={activeZone}
              onZoneChange={selectZone}
              activeLayerId={studio.activeLayerId}
              onActiveLayerChange={studio.setActiveLayerId}
              onLayerPatch={studio.updateZoneLayer}
              onLayerRemove={studio.removeZoneLayer}
              onLayerReorder={studio.reorderZoneLayer}
              onPatch={studio.patchDesign}
              onRemove={studio.clearZoneLayers}
              onClose={() => setWorkspaceMode("overview")}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
