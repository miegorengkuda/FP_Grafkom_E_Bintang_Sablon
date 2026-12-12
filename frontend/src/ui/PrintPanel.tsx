import { INKS, zoneById, type InkId, type ZoneId } from "../data";
import { type Config } from "../state/config";
import { layerInkId, printedZones, zoneLayers } from "../state/design";
import { formatIDR, printSurcharge, unitPrice } from "../state/pricing";

export interface PrintPanelProps {
  readonly config: Config;
  readonly onInkChange: (zone: ZoneId, inkId: InkId) => void;
  readonly onLayerInkChange?: (zone: ZoneId, layerId: string, inkId: InkId) => void;
  readonly onOpenDesign: () => void;
}

/** Per-layer ink picker with the matching print surcharge. */
export function PrintPanel({
  config,
  onInkChange,
  onLayerInkChange,
  onOpenDesign,
}: PrintPanelProps) {
  const zones = printedZones(config);
  const surcharge = printSurcharge(config);
  const price = unitPrice(config);

  if (zones.length === 0) {
    return (
      <>
        <header className="panel-head">
          <h2>Sablon</h2>
          <p>Pilih jenis tinta untuk setiap decal di area cetak yang aktif.</p>
        </header>
        <div className="empty-state">
          <p className="note">
            Belum ada desain sablon. Pasang desain lebih dulu.
          </p>
          <button type="button" className="ghost" onClick={onOpenDesign}>
            Buka panel Unggah
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <header className="panel-head">
        <h2>Sablon</h2>
        <p>Pilih jenis tinta untuk setiap decal di area cetak yang aktif.</p>
      </header>

      {zones.map((zone) => {
        const design = config.designs[zone];
        if (!design) {
          return null;
        }
        const layers = zoneLayers(design).filter((layer) => layer.url.length > 0);
        const zoneLabel = zoneById(zone).label;
        return layers.map((layer, index) => {
          const activeInk = layerInkId(layer, design);
          const heading =
            layers.length > 1
              ? `${zoneLabel} · Layer ${index + 1}: ${layer.name}`
              : `${zoneLabel} · ${layer.name}`;
          return (
            <fieldset className="field drawer-field" key={`${zone}:${layer.id}`}>
              <legend className="drawer-label">{heading}</legend>
              <div className="ink-grid">
                {INKS.map((ink) => (
                  <label key={ink.id} className="ink-option">
                    <input
                      type="radio"
                      name={`ink-${zone}-${layer.id}`}
                      checked={activeInk === ink.id}
                      onChange={() =>
                        onLayerInkChange
                          ? onLayerInkChange(zone, layer.id, ink.id)
                          : onInkChange(zone, ink.id)
                      }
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
        });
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
          Glow in the Dark hanya menyala saat mode Malam aktif. Setiap jenis
          tinta berbeda di satu area dihitung terpisah.
        </p>
      </div>
    </>
  );
}
