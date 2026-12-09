import { useState } from "react";
import {
  DEFAULT_LOGO_STYLE,
  LOGO_MAX_PROMPT_LENGTH,
  LOGO_STYLES,
  isLogoStyle,
  type LogoStyle,
} from "../ai/types";
import { useLogoGenerator } from "../ai/useLogoGenerator";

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
  const trimmed = prompt.trim();
  const readyImage = logo.status === "ready" ? logo.image : null;

  return (
    <div className="ai-panel">
      <label className="field">
        Prompt logo
        <textarea
          maxLength={LOGO_MAX_PROMPT_LENGTH}
          value={prompt}
          placeholder="Contoh: logo kopi gunung bergaya retro"
          onChange={(event) => setPrompt(event.currentTarget.value)}
        />
      </label>
      <small>
        {trimmed.length}/{LOGO_MAX_PROMPT_LENGTH} karakter
      </small>

      <label className="field">
        Gaya
        <select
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
        type="button"
        className="primary"
        disabled={trimmed.length === 0 || logo.status === "loading"}
        onClick={() => {
          void logo.generate(trimmed, style);
        }}
      >
        {logo.status === "loading" ? "Membuat…" : "Generate logo"}
      </button>

      {logo.status === "loading" ? (
        <output aria-live="polite">Membuat logo…</output>
      ) : null}

      {readyImage ? (
        <div className="ai-panel__result">
          <img src={readyImage} alt={`Pratinjau logo ${trimmed}`} />
          <div className="design-preview__meta">
            <span className="ai-badge">
              {logo.demo ? "Logo demo" : `AI · ${logo.provider ?? "provider"}`}
            </span>
            {logo.transparent ? (
              <span className="note">PNG transparan</span>
            ) : null}
          </div>
          {logo.demo ? (
            <p className="note">
              Layanan AI tidak tersedia; logo demo lokal dipakai.
            </p>
          ) : null}
          <button
            type="button"
            className="primary"
            onClick={() => onApply(readyImage, trimmed || "Logo AI")}
          >
            Pasang logo
          </button>
        </div>
      ) : null}

      {logo.status === "error" && logo.message ? (
        <p className="form-error" role="alert">
          {logo.message}
        </p>
      ) : null}

      {logo.status !== "idle" ? (
        <button type="button" className="ghost" onClick={() => logo.reset()}>
          Hapus hasil
        </button>
      ) : null}
    </div>
  );
}
