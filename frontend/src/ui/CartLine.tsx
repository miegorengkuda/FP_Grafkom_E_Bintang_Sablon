import {
  SIZES,
  colorById,
  fabricById,
  measurementsFor,
  productById,
  sizeById,
  type SizeId,
} from "../data";
import { printedZones } from "../state/design";
import { formatIDR, unitPrice } from "../state/pricing";
import type { CartItem } from "../state/config";
import { QuantityField } from "./QuantityField";

export interface CartLineProps {
  readonly item: CartItem;
  readonly onEdit: () => void;
  readonly onDuplicate: () => void;
  readonly onRemove: () => void;
  readonly onSizeChange: (sizeId: SizeId) => void;
  readonly onQuantityChange: (quantity: number) => void;
}

/** One cart line: thumbnail, summary, size picker, quantity and line actions. */
export function CartLine({
  item,
  onEdit,
  onDuplicate,
  onRemove,
  onSizeChange,
  onQuantityChange,
}: CartLineProps) {
  const { config } = item;
  const product = productById(config.productId);
  const size = sizeById(config.sizeId);
  const measure = measurementsFor(config.productId, config.sizeId);
  const color = colorById(config.colorId);
  const fabric = fabricById(config.fabricId);
  const zones = printedZones(config);
  const price = unitPrice(config);
  const lineTotal = price * config.quantity;

  return (
    <li className="cart-line">
      {item.thumbnail ? (
        <img
          className="cart-thumb"
          src={item.thumbnail}
          alt={`Pratinjau ${product.label} ${color.label}`}
        />
      ) : (
        <div
          className="cart-thumb cart-thumb--fallback"
          style={{ background: color.hex }}
          role="img"
          aria-label={`Pratinjau ${product.label} ${color.label}`}
        >
          {product.label}
        </div>
      )}

      <div className="cart-line__body">
        <b>
          {product.label} · {size.label}
        </b>
        <span className="note">
          {color.label} · {fabric.label}
        </span>
        <span className="note">
          {zones.length > 0
            ? `${zones.length} area sablon`
            : "Tanpa sablon"}
          {" · "}
          {formatIDR(price)} / pcs
        </span>

        <fieldset className="cart-line__size">
          <legend className="sr-only">Ukuran</legend>
          <div className="size-grid">
            {SIZES.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className="size-choice"
                aria-pressed={config.sizeId === entry.id}
                onClick={() => onSizeChange(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <span className="note">
            Lebar {measure.chestCm} · Panjang {measure.lengthCm}
            {measure.sleeveCm !== null ? ` · Lengan ${measure.sleeveCm}` : ""} cm
            {size.surcharge > 0 ? ` · +${formatIDR(size.surcharge)}` : ""}
          </span>
        </fieldset>

        <div className="cart-line__actions">
          <button type="button" className="ghost" onClick={onEdit}>
            Edit
          </button>
          <button type="button" className="ghost" onClick={onDuplicate}>
            Duplikasi
          </button>
          <button type="button" className="danger" onClick={onRemove}>
            Hapus
          </button>
        </div>
      </div>

      <div className="cart-line__price">
        <QuantityField
          value={config.quantity}
          label="Jumlah"
          onChange={onQuantityChange}
        />
        <strong>{formatIDR(lineTotal)}</strong>
      </div>
    </li>
  );
}
