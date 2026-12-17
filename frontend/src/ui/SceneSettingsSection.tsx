import type { SceneSettings } from "../scene/scene-settings";
import {
  isEnvironmentSource,
  patchSceneSettings,
} from "../scene/scene-settings";

export interface SceneSettingsSectionProps {
  readonly settings: SceneSettings;
  readonly onChange: (next: SceneSettings) => void;
}

/** Production controls for the environment, mannequin and studio lights. */
export function SceneSettingsSection({
  settings,
  onChange,
}: SceneSettingsSectionProps) {
  const update = (patch: Partial<SceneSettings>) => {
    onChange(patchSceneSettings(settings, patch));
  };

  return (
    <>
      <header className="panel-head">
        <h2>Tampilan 3D</h2>
        <p>Atur mannequin, wardrobe, lampu studio, dan environment.</p>
      </header>

      <fieldset className="field drawer-field">
        <legend className="drawer-label">Elemen studio</legend>
        <div className="settings-list">
          <label className="settings-row">
            <input
              type="checkbox"
              checked={settings.mannequin}
              onChange={(event) =>
                update({ mannequin: event.currentTarget.checked })
              }
            />
            Mannequin
          </label>
          <label className="settings-row">
            <input
              type="checkbox"
              checked={settings.wardrobe}
              onChange={(event) =>
                update({ wardrobe: event.currentTarget.checked })
              }
            />
            Wardrobe
          </label>
          <label className="settings-row">
            <input
              type="checkbox"
              checked={settings.lighting}
              onChange={(event) =>
                update({ lighting: event.currentTarget.checked })
              }
            />
            Lampu studio
          </label>
        </div>
      </fieldset>

      <label className="field drawer-field">
        <span className="drawer-label">Environment</span>
        <select
          className="drawer-select"
          value={settings.environment}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (isEnvironmentSource(value)) {
              update({ environment: value });
            }
          }}
        >
          <option value="auto">Otomatis</option>
          <option value="procedural">Prosedural</option>
          <option value="hdri">HDRI</option>
        </select>
      </label>
      <p className="note">
        HDRI otomatis memakai pencahayaan prosedural bila berkas belum tersedia.
      </p>

      {import.meta.env.DEV ? (
        <label className="settings-row">
          <input
            type="checkbox"
            checked={settings.clippingGuard}
            onChange={(event) =>
              update({ clippingGuard: event.currentTarget.checked })
            }
          />
          Fit wireframe (dev)
        </label>
      ) : null}
    </>
  );
}
