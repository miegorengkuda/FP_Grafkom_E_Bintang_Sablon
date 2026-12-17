import { useState } from "react";
import {
  DEFAULT_LOGO_STYLE,
  LOGO_MAX_PROMPT_LENGTH,
  LOGO_STYLES,
  isLogoStyle,
  type LogoStyle,
} from "../ai/types";
import { useLogoGenerator } from "../ai/useLogoGenerator";
import { prepareArtworkUrl } from "../lib/image";
import { putHighResArtwork } from "../state/highres-store";

const STYLE_LABELS: Readonly<Record<LogoStyle, string>> = {
  grafis: "Grafis",
  retro: "Retro",
  geometris: "Geometris",
};

export interface AiLogoPanelProps {
  readonly onApply: (image: string, prompt: string) => void;
}

/**
 * Prompt box around the logo hook. The hook already falls back to the local
 * demo generator, so this panel only has to explain which source was used.
 */
export function AiLogoPanel({ onApply }: AiLogoPanelProps) {
  const logo = useLogoGenerator();
  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState<LogoStyle>(DEFAULT_LOGO_STYLE);
  const [applying, setApplying] = useState(false);
  const trimmed = prompt.trim();
  const readyImage = logo.status === "ready" ? logo.image : null;
  const canRun = trimmed.length > 0 && logo.status !== "loading";

  const run = () => {
    if (canRun) {
      void logo.generate(trimmed, style);
    }
  };

  const applyImage = async (sourceUrl: string) => {
    if (!readyImage || applying) {
      return;
    }
    setApplying(true);
    try {
      let prepared: Awaited<ReturnType<typeof prepareArtworkUrl>> | null = null;
      try {
        prepared = await prepareArtworkUrl(sourceUrl);
      } catch {
        // A valid service response should always be usable even when the
        // browser cannot decode it into an optimized preview.
        onApply(sourceUrl, trimmed || "Logo AI");
        return;
      }
      if (!prepared) {
        onApply(sourceUrl, trimmed || "Logo AI");
        return;
      }
      try {
        await putHighResArtwork(prepared.preview, prepared.source);
      } catch {
        // The optimized preview still works when high-resolution persistence
        // is unavailable in a restricted browser.
      }
      onApply(prepared.preview, trimmed || "Logo AI");
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="ai-panel">
      <header className="panel-head">
        <h2>AI Desain</h2>
        <p>Buat ilustrasi atau logo sablon dari deskripsi teks.</p>
      </header>

      <label className="field drawer-field">
        <span className="drawer-label">Prompt logo</span>
        <textarea
          className="drawer-textarea"
          maxLength={LOGO_MAX_PROMPT_LENGTH}
          value={prompt}
          placeholder="Contoh: logo kopi gunung bergaya retro"
          onChange={(event) => setPrompt(event.currentTarget.value)}
        />
      </label>
      <p className="drawer-note">
        {trimmed.length}/{LOGO_MAX_PROMPT_LENGTH} karakter
      </p>

      <label className="field drawer-field">
        <span className="drawer-label">Gaya</span>
        <select
          className="drawer-select"
          value={style}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (isLogoStyle(value)) {
              setStyle(value);
            }
          }}
        >
          {LOGO_STYLES.map((entry) => (
            <option key={entry} value={entry}>
              {STYLE_LABELS[entry]}
            </option>
          ))}
        </select>
      </label>

      <button
        className="ai-primary"
        type="button"
        disabled={!canRun}
        onClick={run}
      >
        {logo.status === "loading" ? "Membuat…" : "Buat Desain AI"}
      </button>

      {logo.status === "ready" || logo.status === "error" ? (
        <button className="ai-secondary" type="button" onClick={run}>
          Ulangi
        </button>
      ) : null}

      <section className="ai-results" aria-label="Hasil desain AI">
        {logo.status === "loading" ? (
          <div className="ai-result ai-result--loading">
            <span>Membuat desain…</span>
          </div>
        ) : null}

        {readyImage ? (
          <div className="ai-result">
            <button
              className="ai-result__thumbnail"
              type="button"
              disabled={applying}
              aria-label={`Tambah layer logo ${trimmed || "AI"}`}
              onClick={() => void applyImage(readyImage)}
            >
              <img src={readyImage} alt={`Pratinjau logo ${trimmed}`} />
            </button>
            <div className="ai-result__meta">
              <span className="ai-badge">
                {logo.demo
                  ? "Logo demo"
                  : `AI · ${logo.provider ?? "provider"}`}
              </span>
              {logo.transparent ? (
                <span className="drawer-note">PNG transparan</span>
              ) : null}
            </div>
            <button
              className="ai-result__apply"
              type="button"
              disabled={applying}
              onClick={() => void applyImage(readyImage)}
            >
              Tambah Layer
            </button>
          </div>
        ) : null}

        {logo.status === "error" ? (
          <div className="ai-result ai-result--error" role="alert">
            <strong>Gagal</strong>
            <span>{logo.message ?? "Desain AI tidak dapat dibuat."}</span>
          </div>
        ) : null}

        {logo.status === "idle" ? (
          <div className="ai-result ai-result--empty">
            <span>Hasil AI muncul di sini</span>
          </div>
        ) : null}
      </section>

      {logo.status === "ready" && logo.demo ? (
        <p className="drawer-note">
          Layanan AI tidak tersedia; logo demo lokal dipakai.
        </p>
      ) : null}
    </div>
  );
}
