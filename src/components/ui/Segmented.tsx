"use client";

import { cn } from "@/lib/utils";

/** A few views of one thing: plain words, the open one underlined. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: React.ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-6 gap-y-1", className)}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)} className="pick min-h-[40px] text-[16px]">
          {o.label}
        </button>
      ))}
    </div>
  );
}
