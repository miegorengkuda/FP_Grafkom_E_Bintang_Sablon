import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  COLORS,
  INKS,
  isInkId,
  zonesForProduct,
  type ProductId,
  type ZoneId,
} from "../data";
import type { Config, DesignPlacement } from "../state/config";
import {
  layerInkId,
  zoneLayers,
  type LayerOrder,
  type PrintLayer,
  type PrintLayerPatch,
} from "../state/design";
import { loadArtwork } from "../scene/artwork";
import {
  analyzeArtworkAlpha,
  configureDtfAlphaClamp,
  getDtfAlphaClampOptions,
  type ArtworkAlphaAnalysis,
} from "../scene/print-export";
import {
  calculatePhysicalPrintDimensions,
  PLACEMENT_RANGE,
  printCenterUv,
  printFootprintUv,
  printSizeTierForDimensions,
  safeAspect,
} from "../scene/print-placement";
import {
  getGarmentPanels,
  subscribeGarmentPanels,
  type UvPanel,
  type UvPoint,
} from "../scene/uv-panels";

/** The artboard uses a fixed 400×400 coordinate system. */
const ARTBOARD = 400;

/** Breathing room around the real GLB outline inside the square artboard. */
const PANEL_PADDING = 34;

/** Fallback move range before the GLB panel loads, in artboard pixels. */
const MOVE_RANGE = PLACEMENT_RANGE * (ARTBOARD - PANEL_PADDING * 2);

/** Artwork edge length at scale 1, in artboard pixels. */
const ARTWORK_BASE = 180;

type PanelSide = "front" | "back";

interface PanelTransform {
  readonly scale: number;
  readonly uRange: number;
  readonly vRange: number;
  readonly x: (u: number) => number;
  readonly y: (v: number) => number;
}

/** Fit a real UV island into the 400×400 artboard without distorting it. */
function panelTransform(panel: UvPanel): PanelTransform {
  const uRange = Math.max(panel.bounds.uMax - panel.bounds.uMin, 1e-6);
  const vRange = Math.max(panel.bounds.vMax - panel.bounds.vMin, 1e-6);
  const scale = (ARTBOARD - PANEL_PADDING * 2) / Math.max(uRange, vRange);
  const offsetX = (ARTBOARD - uRange * scale) / 2;
  const offsetY = (ARTBOARD - vRange * scale) / 2;
  return {
    scale,
    uRange,
    vRange,
    x: (u) =>
      offsetX +
      (panel.mirrored ? panel.bounds.uMax - u : u - panel.bounds.uMin) * scale,
    // Baked v grows downward, so it maps directly onto the SVG y axis.
    y: (v) => offsetY + (v - panel.bounds.vMin) * scale,
  };
}

function outlinePath(
  outline: readonly (readonly UvPoint[])[],
  transform: PanelTransform,
): string {
  const commands: string[] = [];
  for (const loop of outline) {
    const start = loop[0];
    if (!start) {
      continue;
    }
    const parts = [`M${transform.x(start.u).toFixed(2)} ${transform.y(start.v).toFixed(2)}`];
    for (let index = 1; index < loop.length; index += 1) {
      const point = loop[index];
      if (!point) {
        continue;
      }
      parts.push(
        `L${transform.x(point.u).toFixed(2)} ${transform.y(point.v).toFixed(2)}`,
      );
    }
    parts.push("Z");
    commands.push(parts.join(" "));
  }
  return commands.join(" ");
}

function bodyPath(neckline: string): string {
  return [
    "M148 78",
    neckline,
    "L300 92",
    "L338 152",
    "L308 176",
    "L278 146",
    "L280 348",
    "Q280 360 268 360",
    "L132 360",
    "Q120 360 120 348",
    "L122 146",
    "L92 176",
    "L62 152",
    "L100 92",
    "Z",
  ].join(" ");
}

const ROUND_FRONT = "C164 98 182 112 200 112 C218 112 236 98 252 78";
const ROUND_BACK = "C166 88 184 96 200 96 C216 96 234 88 252 78";
const V_FRONT = "L190 82 L200 120 L210 82 L252 78";
const POLO_FRONT = "L190 82 L200 98 L210 82 L252 78";
const JACKET_FRONT = "L188 82 L200 104 L212 82 L252 78";
const HOODIE_FRONT = "C166 92 184 104 200 104 C216 104 234 92 252 78";

const PANEL_PATHS: Readonly<
  Record<ProductId, Readonly<Record<PanelSide, string>>>
> = {
  tshirt: { front: bodyPath(ROUND_FRONT), back: bodyPath(ROUND_BACK) },
  jersey: { front: bodyPath(V_FRONT), back: bodyPath(ROUND_BACK) },
  polo: { front: bodyPath(POLO_FRONT), back: bodyPath(ROUND_BACK) },
  "crew-neck": { front: bodyPath(ROUND_FRONT), back: bodyPath(ROUND_BACK) },
  hoodie: { front: bodyPath(HOODIE_FRONT), back: bodyPath(ROUND_BACK) },
  "coach-jacket": { front: bodyPath(JACKET_FRONT), back: bodyPath(ROUND_BACK) },
};

const HOOD_PATH =
  "M156 80 C158 42 176 24 200 24 C224 24 242 42 244 80 C230 64 216 58 200 58 C184 58 170 64 156 80 Z";

const COLLAR_PATHS: Readonly<Partial<Record<ProductId, readonly string[]>>> = {
  polo: [
    "M186 80 L200 98 L188 108 L176 86 Z",
    "M214 80 L200 98 L212 108 L224 86 Z",
  ],
  "coach-jacket": [
    "M180 80 L200 104 L188 114 L166 88 Z",
    "M220 80 L200 104 L212 114 L234 88 Z",
  ],
};

interface Point {
  readonly x: number;
  readonly y: number;
}

interface LayerView {
  readonly layer: PrintLayer;
  readonly aspect: number;
  readonly center: Point;
  readonly width: number;
  readonly height: number;
}

type DragState =
  | {
      readonly kind: "move";
      readonly layerId: string;
      readonly start: Point;
      readonly startX: number;
      readonly startY: number;
    }
  | {
      readonly kind: "scale";
      readonly layerId: string;
      readonly center: Point;
      readonly startDistance: number;
      readonly startScale: number;
    }
  | {
      readonly kind: "rotate";
      readonly layerId: string;
      readonly center: Point;
      readonly startAngle: number;
      readonly startRotation: number;
    }
  | null;

export interface PanelEditor2DProps {
  readonly config: Config;
  readonly activeZone: ZoneId;
  readonly onZoneChange: (zone: ZoneId) => void;
  /** Currently selected layer, or null when the selection is empty. */
  readonly activeLayerId?: string | null;
  readonly onActiveLayerChange?: (layerId: string | null) => void;
  /** Alias kept for callers that expose the React-style setter directly. */
  readonly setActiveLayerId?: (layerId: string | null) => void;
  readonly onLayerPatch?: (
    zone: ZoneId,
    layerId: string,
    patch: PrintLayerPatch,
  ) => void;
  readonly onUpdateLayer?: (
    zone: ZoneId,
    layerId: string,
    patch: PrintLayerPatch,
  ) => void;
  readonly onLayerRemove?: (zone: ZoneId, layerId: string) => void;
  readonly onRemoveLayer?: (zone: ZoneId, layerId: string) => void;
  readonly onLayerReorder?: (
    zone: ZoneId,
    layerId: string,
    order: LayerOrder,
  ) => void;
  readonly onReorderLayer?: (
    zone: ZoneId,
    layerId: string,
    order: LayerOrder,
  ) => void;
  /** Legacy single-layer callbacks used as a fallback by older embedders. */
  readonly onPatch?: (
    zone: ZoneId,
    patch: Partial<DesignPlacement>,
  ) => void;
  readonly onRemove?: (zone: ZoneId) => void;
  readonly onClose: () => void;
}

/** Fallback silhouettes are only used while the real GLB panel is loading. */
function fallbackSilhouette(productId: ProductId, zone: ZoneId): string {
  if (zone === "hood") {
    return HOOD_PATH;
  }
  const side: PanelSide = zone === "back" ? "back" : "front";
  return PANEL_PATHS[productId][side];
}

function clampRotation(value: number): number {
  return ((((value + 180) % 360) + 360) % 360) - 180;
}

/**
 * Native SVG panel editor. All interactions are pointer events on the SVG
 * itself, so no drag-and-drop or canvas library is involved.
 */
export function PanelEditor2D({
  config,
  activeZone,
  onZoneChange,
  activeLayerId = null,
  onActiveLayerChange,
  setActiveLayerId,
  onLayerPatch,
  onUpdateLayer,
  onLayerRemove,
  onRemoveLayer,
  onLayerReorder,
  onReorderLayer,
  onPatch,
  onRemove,
  onClose,
}: PanelEditor2DProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const gizmoRef = useRef<SVGGElement | null>(null);
  const dragRef = useRef<DragState>(null);

  const subscribe = useCallback(
    (listener: () => void) =>
      subscribeGarmentPanels(config.productId, listener),
    [config.productId],
  );
  const getSnapshot = useCallback(
    () => getGarmentPanels(config.productId),
    [config.productId],
  );
  const garmentPanels = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getSnapshot,
  );
  const panel = garmentPanels?.panels[activeZone] ?? null;
  const zones = zonesForProduct(config.productId);
  const transform = useMemo(
    () => (panel ? panelTransform(panel) : null),
    [panel],
  );
  const safeZoneBox = useMemo(() => {
    if (!panel || !transform) {
      return { x: 70, y: 78, width: 260, height: 244 };
    }
    const firstX = transform.x(panel.bounds.uMin);
    const secondX = transform.x(panel.bounds.uMax);
    const firstY = transform.y(panel.bounds.vMin);
    const secondY = transform.y(panel.bounds.vMax);
    const inset = 7;
    const x = Math.max(8, Math.min(firstX, secondX) + inset);
    const y = Math.max(8, Math.min(firstY, secondY) + inset);
    const right = Math.min(
      ARTBOARD - 8,
      Math.max(firstX, secondX) - inset,
    );
    const bottom = Math.min(
      ARTBOARD - 8,
      Math.max(firstY, secondY) - inset,
    );
    return {
      x,
      y,
      width: Math.max(1, right - x),
      height: Math.max(1, bottom - y),
    };
  }, [panel, transform]);

  const design = config.designs[activeZone];
  const layers = useMemo(() => zoneLayers(design), [design]);
  const hasArtwork = layers.some((layer) => layer.url.length > 0);
  const silhouette =
    panel && transform
      ? outlinePath(panel.outline, transform)
      : fallbackSilhouette(config.productId, activeZone);
  const color =
    COLORS.find((entry) => entry.id === config.colorId)?.hex ?? "#ffffff";
  const collars = panel ? [] : COLLAR_PATHS[config.productId] ?? [];

  const [artworkSizes, setArtworkSizes] = useState<
    Readonly<Record<string, { readonly url: string; readonly aspect: number }>>
  >({});
  useEffect(() => {
    let active = true;
    const pending = layers
      .filter((layer) => layer.url.length > 0)
      .map((layer) =>
        loadArtwork(layer.url)
          .then((loaded) => {
            const ratio =
              loaded.naturalWidth > 0 && loaded.naturalHeight > 0
                ? loaded.naturalWidth / loaded.naturalHeight
                : 1;
            return {
              id: layer.id,
              size: {
                url: layer.url,
                aspect: safeAspect(ratio),
              },
            };
          })
          .catch(() => null),
      );
    void Promise.all(pending).then((results) => {
      if (!active) {
        return;
      }
      const sizes: Record<
        string,
        { readonly url: string; readonly aspect: number }
      > = {};
      for (const result of results) {
        if (result) {
          sizes[result.id] = result.size;
        }
      }
      setArtworkSizes(sizes);
    });
    return () => {
      active = false;
    };
  }, [layers]);

  const [alphaAnalyses, setAlphaAnalyses] = useState<
    Readonly<Record<string, ArtworkAlphaAnalysis>>
  >({});
  const [dtfClampEnabled, setDtfClampEnabled] = useState(() =>
    getDtfAlphaClampOptions().enabled,
  );
  const [dtfClampThreshold, setDtfClampThreshold] = useState(() =>
    getDtfAlphaClampOptions().threshold,
  );

  useEffect(() => {
    configureDtfAlphaClamp({
      enabled: dtfClampEnabled,
      threshold: dtfClampThreshold,
    });
  }, [dtfClampEnabled, dtfClampThreshold]);

  useEffect(() => {
    let active = true;
    const pending = layers
      .filter(
        (layer) =>
          layer.url.length > 0 && layerInkId(layer, design) === "dtf",
      )
      .map(async (layer) => {
        try {
          const image = await loadArtwork(layer.url);
          return {
            id: layer.id,
            analysis: analyzeArtworkAlpha(image),
          } as const;
        } catch {
          return null;
        }
      });
    void Promise.all(pending).then((results) => {
      if (!active) {
        return;
      }
      const analyses: Record<string, ArtworkAlphaAnalysis> = {};
      for (const result of results) {
        if (result) {
          analyses[result.id] = result.analysis;
        }
      }
      setAlphaAnalyses(analyses);
    });
    return () => {
      active = false;
    };
  }, [design, layers]);

  const layerViews = useMemo<readonly LayerView[]>(() => {
    return layers.map((layer) => {
      const loaded = artworkSizes[layer.id];
      const aspect =
        loaded && loaded.url === layer.url ? loaded.aspect : 1;
      let center: Point;
      let width: number;
      let height: number;

      if (panel && transform) {
        const footprint = printFootprintUv(
          activeZone,
          layer.scale,
          aspect,
          panel.uvPerMetre,
        );
        const centerUv = printCenterUv(
          panel.bounds,
          layer.x,
          layer.y,
          panel.mirrored,
          panel.anchor,
        );
        center = {
          x: transform.x(centerUv.u),
          y: transform.y(centerUv.v),
        };
        width = footprint.width * transform.scale;
        height = footprint.height * transform.scale;
      } else {
        center = {
          x: ARTBOARD / 2 + layer.x * MOVE_RANGE,
          y: ARTBOARD / 2 + layer.y * MOVE_RANGE,
        };
        width = ARTWORK_BASE * layer.scale;
        height = width / safeAspect(aspect);
      }

      return {
        layer,
        aspect,
        center,
        width,
        height,
      };
    });
  }, [activeZone, artworkSizes, layers, panel, transform]);

  const selectedView =
    layerViews.find((view) => view.layer.id === activeLayerId) ?? null;
  const selectedIndex = selectedView
    ? layers.findIndex((layer) => layer.id === selectedView.layer.id)
    : -1;
  const selectedPhysicalSize = selectedView
    ? calculatePhysicalPrintDimensions(
        activeZone,
        selectedView.layer.scale,
        selectedView.aspect,
      )
    : null;
  const selectedTier = selectedPhysicalSize
    ? printSizeTierForDimensions(selectedPhysicalSize)
    : null;
  const dtfHaloLayers = layers.filter((layer) => {
    if (layerInkId(layer, design) !== "dtf") {
      return false;
    }
    return alphaAnalyses[layer.id]?.hasHaloRisk === true;
  });
  const selectedHasHaloWarning =
    selectedView !== null && dtfHaloLayers.some((layer) => layer.id === selectedView.layer.id);

  const selectLayer = useCallback(
    (layerId: string | null) => {
      const setter = onActiveLayerChange ?? setActiveLayerId;
      setter?.(layerId);
    },
    [onActiveLayerChange, setActiveLayerId],
  );

  const patchLayer = useCallback(
    (layerId: string, patch: PrintLayerPatch) => {
      const layerPatcher = onLayerPatch ?? onUpdateLayer;
      if (layerPatcher) {
        layerPatcher(activeZone, layerId, patch);
        return;
      }
      if (!onPatch) {
        return;
      }
      const legacyPatch: Partial<DesignPlacement> = {
        ...(patch.x !== undefined ? { x: patch.x } : {}),
        ...(patch.y !== undefined ? { y: patch.y } : {}),
        ...(patch.scale !== undefined ? { scale: patch.scale } : {}),
        ...(patch.rotation !== undefined ? { rotation: patch.rotation } : {}),
        ...(patch.url !== undefined || patch.image !== undefined
          ? { image: patch.url ?? patch.image ?? "" }
          : {}),
        ...(patch.name !== undefined ? { name: patch.name } : {}),
      };
      onPatch(activeZone, legacyPatch);
    },
    [activeZone, onLayerPatch, onPatch, onUpdateLayer],
  );

  const removeLayer = useCallback(
    (layerId: string) => {
      const remover = onLayerRemove ?? onRemoveLayer;
      if (remover) {
        remover(activeZone, layerId);
        return;
      }
      onRemove?.(activeZone);
    },
    [activeZone, onLayerRemove, onRemove, onRemoveLayer],
  );

  const reorderLayer = useCallback(
    (layerId: string, order: LayerOrder) => {
      const reorderer = onLayerReorder ?? onReorderLayer;
      reorderer?.(activeZone, layerId, order);
    },
    [activeZone, onLayerReorder, onReorderLayer],
  );

  const moveRangeX =
    panel && transform
      ? PLACEMENT_RANGE * transform.uRange * transform.scale
      : MOVE_RANGE;
  const moveRangeY =
    panel && transform
      ? PLACEMENT_RANGE * transform.vRange * transform.scale
      : MOVE_RANGE;
  const moveSignY = panel ? -1 : 1;

  const toArtboard = (
    event: ReactPointerEvent<SVGElement>,
  ): Point | null => {
    const svg = svgRef.current;
    if (!svg) {
      return null;
    }
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0) {
      return null;
    }
    return {
      x: ((event.clientX - rect.left) / rect.width) * ARTBOARD,
      y: ((event.clientY - rect.top) / rect.height) * ARTBOARD,
    };
  };

  const capture = (event: ReactPointerEvent<SVGElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const svg = svgRef.current;
    if (svg && typeof svg.setPointerCapture === "function") {
      svg.setPointerCapture(event.pointerId);
    }
  };

  const beginMove = (
    event: ReactPointerEvent<SVGElement>,
    layer: PrintLayer,
  ) => {
    capture(event);
    selectLayer(layer.id);
    const point = toArtboard(event);
    if (!point) {
      return;
    }
    gizmoRef.current?.focus();
    dragRef.current = {
      kind: "move",
      layerId: layer.id,
      start: point,
      startX: layer.x,
      startY: layer.y,
    };
  };

  const beginScale = (
    event: ReactPointerEvent<SVGElement>,
    layer: PrintLayer,
    center: Point,
  ) => {
    capture(event);
    selectLayer(layer.id);
    const point = toArtboard(event);
    if (!point) {
      return;
    }
    gizmoRef.current?.focus();
    dragRef.current = {
      kind: "scale",
      layerId: layer.id,
      center,
      startDistance: Math.hypot(point.x - center.x, point.y - center.y) || 1,
      startScale: layer.scale,
    };
  };

  const beginRotate = (
    event: ReactPointerEvent<SVGElement>,
    layer: PrintLayer,
    center: Point,
  ) => {
    capture(event);
    selectLayer(layer.id);
    const point = toArtboard(event);
    if (!point) {
      return;
    }
    gizmoRef.current?.focus();
    dragRef.current = {
      kind: "rotate",
      layerId: layer.id,
      center,
      startAngle: Math.atan2(point.y - center.y, point.x - center.x),
      startRotation: layer.rotation,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) {
      return;
    }
    const point = toArtboard(event);
    if (!point) {
      return;
    }
    event.preventDefault();

    if (drag.kind === "move") {
      patchLayer(drag.layerId, {
        x: drag.startX + (point.x - drag.start.x) / moveRangeX,
        y:
          drag.startY +
          ((point.y - drag.start.y) / moveRangeY) * moveSignY,
      });
      return;
    }

    if (drag.kind === "scale") {
      const distance = Math.hypot(
        point.x - drag.center.x,
        point.y - drag.center.y,
      );
      patchLayer(drag.layerId, {
        scale: drag.startScale * (distance / drag.startDistance),
      });
      return;
    }

    const angle = Math.atan2(
      point.y - drag.center.y,
      point.x - drag.center.x,
    );
    let delta = ((angle - drag.startAngle) * 180) / Math.PI;
    if (delta > 180) {
      delta -= 360;
    } else if (delta < -180) {
      delta += 360;
    }
    patchLayer(drag.layerId, {
      rotation: clampRotation(drag.startRotation + delta),
    });
  };

  const endDrag = (event: ReactPointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (
      svg &&
      typeof svg.hasPointerCapture === "function" &&
      svg.hasPointerCapture(event.pointerId) &&
      typeof svg.releasePointerCapture === "function"
    ) {
      svg.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
  };

  const handleKeyDown = (event: ReactKeyboardEvent<SVGGElement>) => {
    const selected = selectedView;
    if (!selected) {
      return;
    }
    const step = event.shiftKey ? 0.05 : 0.01;
    const vertical = panel ? 1 : -1;
    let dx = 0;
    let dy = 0;

    switch (event.key) {
      case "ArrowUp":
        dy = step * vertical;
        break;
      case "ArrowDown":
        dy = -step * vertical;
        break;
      case "ArrowLeft":
        dx = -step;
        break;
      case "ArrowRight":
        dx = step;
        break;
      case "Delete":
      case "Backspace":
        event.preventDefault();
        removeLayer(selected.layer.id);
        return;
      default:
        return;
    }

    event.preventDefault();
    patchLayer(selected.layer.id, {
      x: selected.layer.x + dx,
      y: selected.layer.y + dy,
    });
  };

  const selectedLayerId = selectedView?.layer.id ?? null;
  useEffect(() => {
    if (selectedLayerId) {
      gizmoRef.current?.focus();
    }
  }, [selectedLayerId]);

  const selectedWidth = selectedView?.width ?? 0;
  const selectedHeight = selectedView?.height ?? 0;
  const rotationHandleY = -selectedHeight / 2 - 20;
  const cornerHandles: readonly {
    readonly x: number;
    readonly y: number;
    readonly cursor: string;
  }[] = [
    { x: -selectedWidth / 2, y: -selectedHeight / 2, cursor: "nwse-resize" },
    { x: selectedWidth / 2, y: -selectedHeight / 2, cursor: "nesw-resize" },
    { x: -selectedWidth / 2, y: selectedHeight / 2, cursor: "nesw-resize" },
    { x: selectedWidth / 2, y: selectedHeight / 2, cursor: "nwse-resize" },
  ];

  return (
    <section
      className="panel-editor workspace-dotted-bg"
      aria-label="Editor panel 2D"
    >
      <button
        className="panel-editor__back"
        type="button"
        onClick={onClose}
      >
        Kembali ke 3D
      </button>

      <div className="panel-editor__bar">
        <div
          className="panel-editor__zones"
          role="group"
          aria-label="Area sablon"
        >
          {zones.map((zone) => (
            <button
              key={zone.id}
              type="button"
              className="panel-editor__zone"
              aria-pressed={activeZone === zone.id}
              onClick={() => onZoneChange(zone.id)}
            >
              {zone.label}
            </button>
          ))}
        </div>

        {selectedView ? (
          <div
            className="panel-editor__contextual"
            role="group"
            aria-label="Kontrol layer aktif"
          >
            <span className="panel-editor__layer-name">
              {selectedView.layer.name}
            </span>
            {selectedPhysicalSize && selectedTier ? (
              <span className="panel-editor__physical-size">
                <span>
                  {selectedPhysicalSize.widthCm.toFixed(1)} ×{" "}
                  {selectedPhysicalSize.heightCm.toFixed(1)} cm
                </span>
                <span
                  className="panel-editor__size-tier"
                  data-tier={selectedTier}
                >
                  {selectedTier}
                </span>
              </span>
            ) : null}
            <select
              className="panel-editor__ink"
              aria-label={`Jenis sablon ${selectedView.layer.name}`}
              value={layerInkId(selectedView.layer, design)}
              onChange={(event) => {
                const value = event.currentTarget.value;
                if (isInkId(value)) {
                  patchLayer(selectedView.layer.id, { inkId: value });
                }
              }}
            >
              {INKS.map((ink) => (
                <option key={ink.id} value={ink.id}>
                  {ink.label}
                </option>
              ))}
            </select>
            <button
              className="placement-action"
              type="button"
              disabled={selectedIndex === layers.length - 1}
              onClick={() =>
                reorderLayer(selectedView.layer.id, "forward")
              }
            >
              Maju
            </button>
            <button
              className="placement-action"
              type="button"
              disabled={selectedIndex <= 0}
              onClick={() =>
                reorderLayer(selectedView.layer.id, "backward")
              }
            >
              Mundur
            </button>
            <button
              className="placement-action"
              type="button"
              onClick={() =>
                patchLayer(selectedView.layer.id, {
                  x: 0,
                  y: 0,
                  scale: 1,
                  rotation: 0,
                })
              }
            >
              Reset
            </button>
            <button
              className="placement-action placement-action--danger"
              type="button"
              onClick={() => removeLayer(selectedView.layer.id)}
            >
              Hapus
            </button>
          </div>
        ) : layers.length > 0 ? (
          <span className="panel-editor__contextual panel-editor__contextual--hint">
            Pilih layer untuk diedit
          </span>
        ) : null}
      </div>

      {dtfHaloLayers.length > 0 ? (
        <details
          className="panel-editor__halo-warning"
          aria-label="Peringatan alpha DTF"
        >
          <summary>
            <strong>Perhatian halo putih DTF</strong>
            <span>
              {dtfHaloLayers.length} layer
              {selectedHasHaloWarning ? " aktif" : ""}
            </span>
          </summary>
          <div className="panel-editor__halo-warning__body">
            <p>
              {selectedHasHaloWarning
                ? "Layer aktif memiliki tepi semi-transparan."
                : "Ada layer DTF dengan tepi semi-transparan."}{" "}
              RIP tertentu dapat mengubahnya menjadi halo putih pada kain
              gelap.
            </p>
            <label>
              <input
                type="checkbox"
                checked={dtfClampEnabled}
                onChange={(event) =>
                  setDtfClampEnabled(event.currentTarget.checked)
                }
              />
              Clamp alpha saat ekspor 300 DPI
            </label>
            <label>
              Ambang alpha
              <input
                type="number"
                min="0.01"
                max="1"
                step="0.05"
                value={dtfClampThreshold}
                onChange={(event) => {
                  const value = Number(event.currentTarget.value);
                  if (Number.isFinite(value)) {
                    setDtfClampThreshold(Math.min(1, Math.max(0.01, value)));
                  }
                }}
              />
            </label>
          </div>
        </details>
      ) : null}

      <svg
        ref={svgRef}
        className="panel-editor__artboard"
        viewBox={`0 0 ${ARTBOARD} ${ARTBOARD}`}
        role="img"
        aria-label="Panel cetak pakaian"
        onPointerDown={() => selectLayer(null)}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={() => {
          dragRef.current = null;
        }}
      >
        <defs>
          <clipPath id="panel-silhouette-clip">
            <path d={silhouette} clipRule="evenodd" />
          </clipPath>
        </defs>

        {!panel && config.productId === "hoodie" && activeZone === "front" ? (
          <path
            d={HOOD_PATH}
            fill={color}
            stroke="rgba(15, 23, 42, 0.14)"
            strokeWidth="1"
          />
        ) : null}

        <path
          d={silhouette}
          fill={color}
          stroke="rgba(15, 23, 42, 0.14)"
          strokeWidth="1"
        />

        {collars.map((path) => (
          <path
            key={path}
            d={path}
            fill={color}
            stroke="rgba(15, 23, 42, 0.14)"
            strokeWidth="1"
          />
        ))}

        {hasArtwork ? (
          <g clipPath="url(#panel-silhouette-clip)">
            {layerViews.map((view) =>
              view.layer.url.length > 0 ? (
                <g
                  key={view.layer.id}
                  transform={`translate(${view.center.x} ${view.center.y}) rotate(${view.layer.rotation})`}
                >
                  <image
                    href={view.layer.url}
                    x={-view.width / 2}
                    y={-view.height / 2}
                    width={view.width}
                    height={view.height}
                    preserveAspectRatio="xMidYMid meet"
                    cursor="grab"
                    onPointerDown={(event) =>
                      beginMove(event, view.layer)
                    }
                  />
                </g>
              ) : null,
            )}
          </g>
        ) : (
          <g className="panel-editor__empty" aria-hidden="true">
            <rect
              x="78"
              y="148"
              width="244"
              height="108"
              rx="10"
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth="1.5"
              strokeDasharray="6 5"
            />
            <text x="200" y="196" textAnchor="middle">
              <tspan x="200" dy="0">Unggah atau pilih desain</tspan>
              <tspan x="200" dy="16">dari panel kiri</tspan>
            </text>
          </g>
        )}

        <rect
          className="panel-editor__safe-zone"
          x={safeZoneBox.x}
          y={safeZoneBox.y}
          width={safeZoneBox.width}
          height={safeZoneBox.height}
          fill="none"
          stroke="var(--selection-stroke)"
          strokeWidth="1"
          strokeDasharray="5 4"
          pointerEvents="none"
          aria-hidden="true"
        />

        {selectedView ? (
          <g
            ref={gizmoRef}
            className="panel-editor__selection"
            transform={`translate(${selectedView.center.x} ${selectedView.center.y}) rotate(${selectedView.layer.rotation})`}
            tabIndex={0}
            role="group"
            aria-label={`Posisi layer ${selectedView.layer.name}. Gunakan tombol panah untuk menggeser.`}
            onKeyDown={handleKeyDown}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <line
              x1="0"
              y1={-selectedHeight / 2}
              x2="0"
              y2={rotationHandleY}
              stroke="var(--selection-stroke)"
              strokeWidth="1.5"
            />
            <circle
              cx="0"
              cy={rotationHandleY}
              r="5"
              fill="var(--selection-handle-fill)"
              stroke="var(--selection-stroke)"
              strokeWidth="1.5"
              cursor="grab"
              onPointerDown={(event) =>
                beginRotate(event, selectedView.layer, selectedView.center)
              }
            />

            <rect
              className="panel-editor__frame"
              x={-selectedWidth / 2}
              y={-selectedHeight / 2}
              width={selectedWidth}
              height={selectedHeight}
              fill="transparent"
              stroke="var(--selection-stroke)"
              strokeWidth="1.5"
              cursor="grab"
              onPointerDown={(event) =>
                beginMove(event, selectedView.layer)
              }
            />

            {cornerHandles.map((handle) => (
              <rect
                key={`${handle.x}-${handle.y}`}
                x={handle.x - 4}
                y={handle.y - 4}
                width="8"
                height="8"
                fill="var(--selection-handle-fill)"
                stroke="var(--selection-stroke)"
                strokeWidth="1.5"
                cursor={handle.cursor}
                onPointerDown={(event) =>
                  beginScale(event, selectedView.layer, selectedView.center)
                }
              />
            ))}
          </g>
        ) : null}
      </svg>
    </section>
  );
}
