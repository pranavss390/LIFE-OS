"use client";

import { useState } from "react";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "min" | "max"> & {
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
};

/** A number box you can type in freely: limits are applied when you leave it, not on every keystroke. */
export function NumberInput({ value, min, max, onChange, onBlur, onKeyDown, ...rest }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const settle = () => {
    if (draft === null) return;
    const n = Number(draft);
    if (draft.trim() && Number.isFinite(n)) {
      const kept = Math.max(min, Math.min(max, n));
      if (kept !== value) onChange(kept);
    }
    setDraft(null);
  };
  return (
    <input
      {...rest}
      type="number"
      min={min}
      max={max}
      value={draft ?? value}
      onChange={(e) => {
        const t = e.target.value;
        setDraft(t);
        const n = Number(t);
        if (t.trim() && Number.isFinite(n) && n >= min && n <= max) onChange(n);
      }}
      onBlur={(e) => {
        settle();
        onBlur?.(e);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") settle();
        onKeyDown?.(e);
      }}
    />
  );
}
