import { MAX_QUANTITY, MIN_QUANTITY } from "../state/config";

export interface QuantityFieldProps {
  readonly value: number;
  readonly onChange: (value: number) => void;
  readonly label?: string;
  /** Inline topbar variant: hides the label visually and keeps the input compact. */
  readonly compact?: boolean;
}

/** Quantity input clamped by the state contract. */
export function QuantityField({
  value,
  onChange,
  label = "Jumlah",
  compact = false,
}: QuantityFieldProps) {
  return (
    <label
      className={
        compact ? "field quantity-field quantity-field--compact" : "field quantity-field"
      }
    >
      <span className={compact ? "sr-only" : undefined}>{label}</span>
      <input
        type="number"
        inputMode="numeric"
        min={MIN_QUANTITY}
        max={MAX_QUANTITY}
        value={value}
        onChange={(event) => {
          const next = Number(event.currentTarget.value);
          onChange(Number.isFinite(next) ? next : MIN_QUANTITY);
        }}
      />
    </label>
  );
}
