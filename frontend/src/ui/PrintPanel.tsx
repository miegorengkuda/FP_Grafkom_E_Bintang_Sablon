import { INKS, zoneById, type InkId, type ZoneId } from "../data";
import type { Config } from "../state/config";
import { printedZones } from "../state/design";
import { formatIDR, printSurcharge, unitPrice } from "../state/pricing";

export interface PrintPanelProps {
  readonly config: Config;
  readonly onInkChange: (zone: ZoneId, inkId: InkId) => void;
  readonly onOpenDesign: () => void;
}

/** Per-zone ink picker with the matching print surcharge. */
export function PrintPanel({
  config,
  onInkChange,
  onOpenDesign,
}: PrintPanelProps) {
  const zones = printedZones(config);
  const surcharge = printSurcharge(config);
  const price = unitPrice(config);

  if (zones.length === 0) {
    return (
      <div className="empty-state">
        <p className="note">Belum ada desain sablon. Pasang desain lebih dulu.</p>
        <button type="button" className="ghost" onClick={onOpenDesign}>
          Buka tab Desain
        </button>
      </div>
    );
  }

  return (
    <>
      {zones.map((zone) => {
        const design = config.designs[zone];
        if (!design) {
          return null;
        }
        return (
          <fieldset className="field" key={zone}>
            <legend>
              {zoneById(zone).label} · {design.name}
            </legend>
            <div className="ink-grid">
              {INKS.map((ink) => (
                <label key={ink.id} className="ink-option">
                  <input
                    type="radio"
                    name={`ink-${zone}`}
                    checked={design.inkId === ink.id}
                    onChange={() => onInkChange(zone, ink.id)}
                  />
                  <span>{ink.label}</span>
                  <small>+{formatIDR(ink.surcharge)}</small>
                  {ink.glowsInTheDark ? (
                    <span className="ai-badge">Malam</span>
                  ) : null}
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}

      <div className="buy">
        <div className="buy__row">
          <span className="note">Biaya sablon</span>
          <strong>{formatIDR(surcharge)}</strong>
        </div>
        <div className="buy__row">
          <span className="note">Harga per pcs</span>
          <strong>{formatIDR(price)}</strong>
        </div>
        <p className="note">
          Glow in the Dark hanya menyala saat mode Malam aktif.
        </p>
      </div>
    </>
  );
}
