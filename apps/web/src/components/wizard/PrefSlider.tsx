"use client";

import type { SliderDef } from "@via/core/constants";

export function PrefSlider({
  def,
  value,
  onChange,
}: {
  def: SliderDef;
  value: number;
  onChange: (v: number) => void;
}) {
  const id = `pref-${def.key}`;
  return (
    <div className="border-t border-line py-5">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="text-base font-medium">
          {def.label}
        </label>
        <span className="font-mono text-sm tabular-nums">{value}</span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={10}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="via-slider"
        style={{ ["--p" as string]: `${value * 10}%` }}
      />
      {def.ends && (
        <div className="mt-3 flex justify-between text-sm text-graphite-500">
          <span>{def.ends[0]}</span>
          <span>{def.ends[1]}</span>
        </div>
      )}
    </div>
  );
}
