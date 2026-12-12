import { useRef, useState } from "react";
import { ZONES, type ZoneId } from "../data";
import { readImageFile } from "../lib/image";
import {
  UPLOAD_ACCEPT,
  uploadErrorMessage,
  validateUpload,
} from "../lib/upload";
import type { Config, DesignSource } from "../state/config";
import {
  zoneLayers,
  type DesignInput,
  type PrintLayer,
} from "../state/design";

const SAMPLES = [
  { name: "Surya", image: "/designs/Surya.png" },
  { name: "Orbit", image: "/designs/Orbit.png" },
  { name: "Puncak", image: "/designs/Puncak.png" },
] as const;

export interface DesignPanelProps {
  readonly config: Config;
  readonly activeZone: ZoneId;
  readonly onZoneChange: (zone: ZoneId) => void;
  readonly onPlace: (zone: ZoneId, input: DesignInput) => void;
  readonly onRemove: (zone: ZoneId) => void;
  readonly onOpenEditor: () => void;
}

/** Uploads, presets and saved artwork for the active print zone. */
export function DesignPanel({
  config,
  activeZone,
  onZoneChange,
  onPlace,
  onRemove,
  onOpenEditor,
}: DesignPanelProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const design = config.designs[activeZone];
  const layers = zoneLayers(design);
  const seen = new Set<string>();
  const uploaded: {
    readonly layer: PrintLayer;
    readonly source: DesignSource;
  }[] = [];
  for (const zone of ZONES) {
    const placed = config.designs[zone.id];
    if (!placed) {
      continue;
    }
    for (const layer of zoneLayers(placed)) {
      if (layer.url.length === 0 || seen.has(layer.url)) {
        continue;
      }
      seen.add(layer.url);
      uploaded.push({ layer, source: placed.source ?? "sample" });
    }
  }

  const apply = (input: DesignInput) => {
    setError(null);
    onPlace(activeZone, input);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) {
      return;
    }
    const problem = validateUpload(file);
    if (problem) {
      setError(uploadErrorMessage(problem));
      return;
    }
    try {
      const image = await readImageFile(file);
      apply({ image, name: file.name, source: "upload" });
    } catch {
      setError("Gambar gagal dibaca. Coba berkas lain.");
    }
  };

  return (
    <div
      className={
        dragging ? "design-panel design-panel--dragging" : "design-panel"
      }
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) {
          setDragging(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        void handleFile(event.dataTransfer.files[0]);
      }}
    >
      <header className="panel-head">
        <h2>Unggah Desain</h2>
        <p>Unggah file gambar PNG, JPG, atau WebP untuk zona cetak aktif.</p>
      </header>

      <fieldset className="field drawer-field">
        <legend className="drawer-label">Zona cetak</legend>
        <div className="panel-zone-grid">
          {ZONES.map((zone) => (
            <button
              key={zone.id}
              type="button"
              className="panel-zone-pill"
              aria-pressed={activeZone === zone.id}
              onClick={() => onZoneChange(zone.id)}
            >
              {zone.label}
              {zoneLayers(config.designs[zone.id]).length > 0 ? " •" : ""}
            </button>
          ))}
        </div>
      </fieldset>

      <input
        ref={fileRef}
        type="file"
        accept={UPLOAD_ACCEPT}
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          void handleFile(file);
        }}
      />

      <button
        className="upload-trigger"
        type="button"
        onClick={() => fileRef.current?.click()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
        </svg>
        Unggah gambar
      </button>

      <p className="drawer-note">
        PNG, JPG, atau WebP hingga 8 MB. Tarik berkas ke panel ini untuk
        mengunggah.
      </p>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      {design && layers.length > 0 ? (
        <div className="design-panel__current">
          <span>{layers.length} layer aktif</span>
          <strong>{design.name ?? "Desain"}</strong>
          <button
            className="placement-action placement-action--danger"
            type="button"
            onClick={() => onRemove(activeZone)}
          >
            Hapus
          </button>
        </div>
      ) : null}

      <section className="design-panel__section" aria-label="Contoh desain">
        <h3>Contoh desain</h3>
        <div className="asset-grid">
          {SAMPLES.map((sample) => (
            <button
              key={sample.name}
              type="button"
              className="asset-tile"
              onClick={() =>
                apply({
                  image: sample.image,
                  name: sample.name,
                  source: "sample",
                })
              }
            >
              <img src={sample.image} alt="" />
              <span>{sample.name}</span>
            </button>
          ))}
        </div>
      </section>

      {uploaded.length > 0 ? (
        <section className="design-panel__section" aria-label="Aset tersimpan">
          <h3>Aset tersimpan</h3>
          <div className="asset-grid">
            {uploaded.map((asset) => (
              <button
                key={`${asset.layer.id}-${asset.layer.url.slice(-16)}`}
                type="button"
                className="asset-tile"
                onClick={() =>
                  apply({
                    image: asset.layer.url,
                    name: asset.layer.name,
                    source: asset.source,
                  })
                }
              >
                <img src={asset.layer.url} alt="" />
                <span>{asset.layer.name}</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <button
        className="editor-open"
        type="button"
        onClick={onOpenEditor}
      >
        Buka Editor Panel 2D
      </button>
    </div>
  );
}
