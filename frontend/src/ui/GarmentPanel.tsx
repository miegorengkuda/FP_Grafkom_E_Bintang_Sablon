import {
  COLORS,
  FABRICS,
  PRODUCTS,
  SIZES,
  fabricById,
  measurementsFor,
  productById,
  sizeById,
} from "../data";
import type { Config } from "../state/config";
import { formatIDR } from "../state/pricing";

export interface GarmentPanelProps {
  readonly config: Config;
  readonly onChange: (patch: Partial<Config>) => void;
}

/** Product, size, colour and fabric pickers with the matching size chart row. */
export function GarmentPanel({ config, onChange }: GarmentPanelProps) {
  const product = productById(config.productId);
  const size = sizeById(config.sizeId);
  const fabric = fabricById(config.fabricId);
  const measure = measurementsFor(config.productId, config.sizeId);

  return (
    <>
      <label className="field">
        Model pakaian
        <select
          value={config.productId}
          onChange={(event) => {
            const value = event.currentTarget.value;
            const next = PRODUCTS.find((entry) => entry.id === value);
            if (next) {
              onChange({ productId: next.id });
            }
          }}
        >
          {PRODUCTS.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.label} · {formatIDR(entry.basePrice)}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="field">
        <legend>Ukuran</legend>
        <div className="choice-grid">
          {SIZES.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="choice"
              aria-pressed={config.sizeId === entry.id}
              onClick={() => onChange({ sizeId: entry.id })}
            >
              {entry.label}
            </button>
          ))}
        </div>
      </fieldset>

      <p className="note">
        Lebar {measure.chestCm} · Panjang {measure.lengthCm}
        {measure.sleeveCm !== null ? ` · Lengan ${measure.sleeveCm}` : ""} cm
      </p>

      <fieldset className="field">
        <legend>Warna kain</legend>
        <div className="swatches">
          {COLORS.map((color) => (
            <button
              key={color.id}
              type="button"
              className="swatch"
              style={{ background: color.hex }}
              title={color.label}
              aria-label={color.label}
              aria-pressed={config.colorId === color.id}
              onClick={() => onChange({ colorId: color.id })}
            />
          ))}
        </div>
      </fieldset>

      <label className="field">
        Bahan kain
        <select
          value={config.fabricId}
          onChange={(event) => {
            const value = event.currentTarget.value;
            const next = FABRICS.find((entry) => entry.id === value);
            if (next) {
              onChange({ fabricId: next.id });
            }
          }}
        >
          {FABRICS.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.label}
              {entry.surcharge > 0 ? ` (+${formatIDR(entry.surcharge)})` : ""}
            </option>
          ))}
        </select>
      </label>

      <p className="note">
        {product.label} · {size.label} · {fabric.label}
        {size.surcharge > 0 ? ` · ukuran +${formatIDR(size.surcharge)}` : ""}
        {fabric.surcharge > 0
          ? ` · kain +${formatIDR(fabric.surcharge)}`
          : " · kain tanpa biaya tambahan"}
      </p>
    </>
  );
}
