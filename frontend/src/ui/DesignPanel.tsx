import { useRef, useState } from "react";
import { zoneById, zonesForProduct, type ZoneId } from "../data";
import { prepareArtworkFile } from "../lib/image";
import {
  UPLOAD_ACCEPT,
  uploadErrorMessage,
  validateUpload,
} from "../lib/upload";
import type { Config } from "../state/config";
import { putHighResArtwork } from "../state/highres-store";
import {
  assetUsage,
  type SavedAsset,
  type SavedAssetInput,
} from "../state/assets";
import { zoneLayers, type DesignInput } from "../state/design";

export interface DesignPanelProps {
  readonly config: Config;
  readonly activeZone: ZoneId;
  readonly onZoneChange: (zone: ZoneId) => void;
  readonly onPlace: (zone: ZoneId, input: DesignInput) => void;
  readonly onOpenEditor: () => void;
  /** Saved artwork, newest first, owned by the customer. */
  readonly assets: readonly SavedAsset[];
  readonly onSaveAsset: (input: SavedAssetInput) => void;
  readonly onDeleteAsset: (id: string) => void;
}

/** Uploads and saved artwork for the active print zone. */
export function DesignPanel({
  config,
  activeZone,
  onZoneChange,
  onPlace,
  onOpenEditor,
  assets,
  onSaveAsset,
  onDeleteAsset,
}: DesignPanelProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const usage = assetUsage(config);
  const zones = zonesForProduct(config.productId);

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
      const prepared = await prepareArtworkFile(file);
      let highResKey: string | undefined;
      try {
        const stored = await putHighResArtwork(
          prepared.preview,
          prepared.source,
        );
        highResKey = stored.contentHash;
      } catch {
        // A restricted IndexedDB must not prevent the lightweight artwork from
        // being placed; production export will fall back to the preview.
      }
      onSaveAsset({
        image: prepared.preview,
        name: file.name,
        source: "upload",
        ...(highResKey ? { highResKey } : {}),
      });
      apply({
        image: prepared.preview,
        name: file.name,
        source: "upload",
      });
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
          {zones.map((zone) => (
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

      {assets.length > 0 ? (
        <section className="design-panel__section" aria-label="Aset tersimpan">
          <h3>Aset tersimpan</h3>
          <div className="asset-grid">
            {assets.map((asset) => {
              const zones = usage.get(asset.url) ?? [];
              return (
                <div className="asset-tile-wrap" key={asset.id}>
                  <button
                    type="button"
                    className="asset-tile"
                    onClick={() =>
                      apply({
                        image: asset.url,
                        name: asset.name,
                        source: asset.source,
                      })
                    }
                  >
                    <img src={asset.url} alt="" />
                    <span>{asset.name}</span>
                    {zones.length > 0 ? (
                      <small className="asset-tile__usage">
                        Dipakai di{" "}
                        {zones.map((zone) => zoneById(zone).label).join(", ")}
                      </small>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    className="asset-tile__delete"
                    aria-label={`Hapus ${asset.name}`}
                    onClick={() => onDeleteAsset(asset.id)}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M6 7h12M9 7V5h6v2m-8 0 1 12h8l1-12" />
                    </svg>
                  </button>
                </div>
              );
            })}
          </div>
          <p className="drawer-note">
            Berkas tersimpan sampai Anda menghapusnya sendiri. Menghapus berkas
            juga melepas desain yang memakainya.
          </p>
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
