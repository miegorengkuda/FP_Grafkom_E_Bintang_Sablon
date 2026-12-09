import { MAX_QUANTITY, MIN_QUANTITY } from "../state/config";

export interface QuantityFieldProps {
  readonly value: number;
  readonly onChange: (value: number) => void;
  readonly label?: string;
}

/** Quantity input clamped by the state contract. */
export function QuantityField({
  value,
  onChange,
  label = "Jumlah",
}: QuantityFieldProps) {
  return (
    <label className="field quantity-field">
      {label}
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
