import { useState } from "react";
import { ZONES, zoneById, type ZoneId } from "../data";
import { inkById } from "../data/inks";
import { readImageFile } from "../lib/image";
import {
  UPLOAD_ACCEPT,
  uploadErrorMessage,
  validateUpload,
} from "../lib/upload";
import type { CameraView } from "../scene/camera";
import type {
  Config,
  DesignPlacement,
  DesignSource,
} from "../state/config";
import type { DesignInput } from "../state/design";
import { AiLogoPanel } from "./AiLogoPanel";
import { DesignPlacementControls } from "./DesignPlacementControls";

const SAMPLES = [
  { name: "Surya", image: "/designs/Surya.png" },
  { name: "Orbit", image: "/designs/Orbit.png" },
  { name: "Puncak", image: "/designs/Puncak.png" },
] as const;

const SOURCE_LABELS: Readonly<Record<DesignSource, string>> = {
  sample: "Contoh",
  upload: "Upload",
  ai: "AI",
};

const SOURCES: readonly DesignSource[] = ["sample", "upload", "ai"];

export interface DesignPanelProps {
  readonly config: Config;
  readonly onPlace: (zone: ZoneId, input: DesignInput) => void;
  readonly onPatch: (zone: ZoneId, patch: Partial<DesignPlacement>) => void;
  readonly onRemove: (zone: ZoneId) => void;
  readonly onViewChange: (view: CameraView) => void;
}

/** Zone picker, artwork sources and placement controls for the print design. */
export function DesignPanel({
  config,
  onPlace,
  onPatch,
  onRemove,
  onViewChange,
}: DesignPanelProps) {
  const [zone, setZone] = useState<ZoneId>("front");
  const [source, setSource] = useState<DesignSource>("sample");
  const [error, setError] = useState<string | null>(null);

  const design = config.designs[zone];
  const ink = design ? inkById(design.inkId) : null;

  const selectZone = (next: ZoneId) => {
    setZone(next);
    setError(null);
    onViewChange(next === "back" ? "back" : "front");
  };

  const apply = (input: DesignInput) => {
    setError(null);
    onPlace(zone, input);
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
    <>
      <fieldset className="field">
        <legend>Area sablon</legend>
        <div className="choice-grid">
          {ZONES.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="choice"
              aria-pressed={zone === entry.id}
              onClick={() => selectZone(entry.id)}
            >
              {entry.label}
              {config.designs[entry.id] ? " •" : ""}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="tabs" role="group" aria-label="Sumber desain">
        {SOURCES.map((entry) => (
          <button
            key={entry}
            type="button"
            aria-pressed={source === entry}
            onClick={() => setSource(entry)}
          >
            {SOURCE_LABELS[entry]}
          </button>
        ))}
      </div>

      {source === "sample" ? (
        <div className="gallery">
          {SAMPLES.map((sample) => (
            <button
              key={sample.name}
              type="button"
              onClick={() =>
                apply({
                  image: sample.image,
                  name: sample.name,
                  source: "sample",
                })
              }
            >
              <img src={sample.image} alt="" />
              {sample.name}
            </button>
          ))}
        </div>
      ) : null}

      {source === "upload" ? (
        <label className="field">
          Pilih gambar
          <input
            type="file"
            accept={UPLOAD_ACCEPT}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              void handleFile(file);
            }}
          />
        </label>
      ) : null}

      {source === "upload" ? (
        <p className="note">
          PNG, JPG, atau WebP hingga 8 MB. Gambar diperkecil otomatis.
        </p>
      ) : null}

      <div hidden={source !== "ai"}>
        <AiLogoPanel
          onApply={(image, prompt) =>
            apply({
              image,
              name: prompt || "Logo AI",
              source: "ai",
            })
          }
        />
      </div>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      {design ? (
        <section
          className="design-preview"
          aria-label={`Desain ${zoneById(zone).label}`}
        >
          {design.image ? (
            <img src={design.image} alt={`Desain ${design.name}`} />
          ) : (
            <p className="form-error" role="alert">
              Gambar desain tidak tersimpan karena kuota. Unggah ulang.
            </p>
          )}
          <div className="design-preview__meta">
            <span>{design.name}</span>
            <span>
              {SOURCE_LABELS[design.source]}
              {ink ? ` · ${ink.label}` : ""}
            </span>
          </div>
          <DesignPlacementControls
            design={design}
            onChange={(patch) => onPatch(zone, patch)}
          />
          <div className="cart-line__actions">
            <button
              type="button"
              className="ghost"
              onClick={() =>
                onPatch(zone, { x: 0, y: 0, scale: 1, rotation: 0 })
              }
            >
              Reset posisi
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => onRemove(zone)}
            >
              Hapus desain
            </button>
          </div>
          <p className="note">Atur metode sablon di tab Sablon.</p>
        </section>
      ) : (
        <p className="note">
          Belum ada desain di area {zoneById(zone).label.toLowerCase()}.
        </p>
      )}
    </>
  );
}
