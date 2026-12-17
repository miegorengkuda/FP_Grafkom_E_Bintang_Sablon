import type { SceneSettings } from "./scene-settings";
import { isEnvironmentSource, patchSceneSettings } from "./scene-settings";

export interface SceneSettingsPanelProps {
  readonly settings: SceneSettings;
  readonly onChange: (next: SceneSettings) => void;
}

const shellStyle = {
  position: "absolute" as const,
  top: 12,
  right: 12,
  width: 184,
  padding: "10px 12px",
  border: "1px solid rgba(255,255,255,0.16)",
  borderRadius: 12,
  background: "rgba(24, 30, 26, 0.82)",
  color: "#f4f6f1",
  fontSize: 12,
  backdropFilter: "blur(8px)",
};

const legendStyle = {
  padding: "0 4px",
  fontWeight: 700,
  letterSpacing: "0.04em",
};

const rowStyle = {
  display: "flex",
  alignItems: "center",
  gap: 7,
  minHeight: 26,
};

/**
 * Temporary debug controls for M6. The real shop UI owns production controls;
 * this panel exists so the environment can be inspected before M7 lands.
 */
export function SceneSettingsPanel({
  settings,
  onChange,
}: SceneSettingsPanelProps) {
  const update = (patch: Partial<SceneSettings>) => {
    onChange(patchSceneSettings(settings, patch));
  };

  return (
    <fieldset style={shellStyle} aria-label="Pengaturan pratinjau 3D">
      <legend style={legendStyle}>Scene</legend>
      <label style={rowStyle}>
        <input
          type="checkbox"
          checked={settings.mannequin}
          onChange={(event) => update({ mannequin: event.currentTarget.checked })}
        />
        Mannequin
      </label>
      <label style={rowStyle}>
        <input
          type="checkbox"
          checked={settings.wardrobe}
          onChange={(event) => update({ wardrobe: event.currentTarget.checked })}
        />
        Wardrobe
      </label>
      <label style={rowStyle}>
        <input
          type="checkbox"
          checked={settings.lighting}
          onChange={(event) => update({ lighting: event.currentTarget.checked })}
        />
        Studio lights
      </label>
      <label style={rowStyle}>
        <input
          type="checkbox"
          checked={settings.clippingGuard}
          onChange={(event) =>
            update({ clippingGuard: event.currentTarget.checked })
          }
        />
        Fit wireframe
      </label>
      <label style={{ display: "grid", gap: 4, marginTop: 6 }}>
        <span>Environment</span>
        <select
          value={settings.environment}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (isEnvironmentSource(value)) {
              update({ environment: value });
            }
          }}
        >
          <option value="auto">Auto</option>
          <option value="hdri">HDRI</option>
          <option value="procedural">Procedural</option>
        </select>
      </label>
    </fieldset>
  );
}
