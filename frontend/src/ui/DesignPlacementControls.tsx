import { useId } from "react";
import {
  DESIGN_ROTATION_RANGE,
  DESIGN_SCALE_RANGE,
  DESIGN_XY_RANGE,
  type DesignPlacement,
} from "../state/config";

export interface DesignPlacementControlsProps {
  readonly design: DesignPlacement;
  readonly onChange: (patch: Partial<DesignPlacement>) => void;
}

interface RangeControlProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly onChange: (value: number) => void;
}

function RangeControl({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: RangeControlProps) {
  const id = useId();
  return (
    <div className="range-row">
      <div className="range-row__head">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>{value.toFixed(step < 1 ? 2 : 0)}</output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
      />
    </div>
  );
}

/** Position, scale and rotation sliders for one placed design. */
export function DesignPlacementControls({
  design,
  onChange,
}: DesignPlacementControlsProps) {
  return (
    <>
      <RangeControl
        label="Horizontal"
        value={design.x}
        min={DESIGN_XY_RANGE.min}
        max={DESIGN_XY_RANGE.max}
        step={0.02}
        onChange={(value) => onChange({ x: value })}
      />
      <RangeControl
        label="Vertikal"
        value={design.y}
        min={DESIGN_XY_RANGE.min}
        max={DESIGN_XY_RANGE.max}
        step={0.02}
        onChange={(value) => onChange({ y: value })}
      />
      <RangeControl
        label="Skala"
        value={design.scale}
        min={DESIGN_SCALE_RANGE.min}
        max={DESIGN_SCALE_RANGE.max}
        step={0.05}
        onChange={(value) => onChange({ scale: value })}
      />
      <RangeControl
        label="Rotasi"
        value={design.rotation}
        min={DESIGN_ROTATION_RANGE.min}
        max={DESIGN_ROTATION_RANGE.max}
        step={5}
        onChange={(value) => onChange({ rotation: value })}
      />
    </>
  );
}
