"use client";

import { cn } from "@/lib/utils";

// Kept here rather than read from chapters.tsx, which imports these pages.
const SECTIONS = [
  { id: "command", short: "Command" },
  { id: "studies", short: "Studies" },
  { id: "notes", short: "Notes" },
  { id: "health", short: "Health" },
  { id: "mind", short: "Mind" },
];

/**
 * A section's settings page: ruled rows, the name and a line of what it does on the left,
 * the controls on the right. Saves as you change things, like the rest of Sepra.
 */
export function SettingsPage({ chapter, children }: { chapter: string; children: React.ReactNode }) {
  const others = SECTIONS.filter((c) => c.id !== chapter);
  return (
    <div className="max-w-5xl">
      <div className="border-t-2 border-parchment">{children}</div>
      <p className="mt-6 font-sans text-[13px] text-parchment-muted">
        Settings for the other sections:{" "}
        {others.map((c, i) => (
          <span key={c.id}>
            {i > 0 && <span aria-hidden> · </span>}
            <a href={`#${c.id}-settings`} className="-my-2 inline-block py-2 font-semibold text-parchment underline-offset-4 hover:underline">
              {c.short}
            </a>
          </span>
        ))}
      </p>
    </div>
  );
}

export function Row({ id, title, about, children, className }: { id?: string; title: string; about?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={cn("grid scroll-mt-[calc(var(--nav-h)+64px)] gap-4 border-b border-parchment/30 py-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-10", className)}>
      <div>
        <h3 className="font-display text-[21px] font-bold leading-tight">{title}</h3>
        {about && <p className="mt-1 font-sans text-[13px] leading-relaxed text-parchment-muted">{about}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** A labelled field inside a row. */
export function Field({ label, hint, children, className }: { label: string; hint?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="font-sans text-[13px] font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[13px] text-parchment-muted">{hint}</span>}
    </label>
  );
}

/** A plain row of choices; the chosen one is filled. */
export function Choice<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: React.ReactNode }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn("border px-2.5 py-1 font-sans text-[13px] font-semibold", value === o.value ? "border-parchment bg-parchment text-obsidian" : "border-parchment/30 text-parchment-dim hover:border-parchment")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 font-sans text-[14px]">
      <input type="checkbox" className="accent-gold" checked={on} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** A link to where a setting is used, for settings that live beside their work. */
export function GoTo({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="-my-2 inline-block py-2 font-sans text-[13px] font-semibold underline underline-offset-4">
      {children}
    </a>
  );
}

/** "Change this in Settings" line, used where a setting used to sit. */
export function SettingsLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="-my-2 inline-block py-2 font-sans text-[13px] font-semibold text-parchment-muted underline-offset-4 hover:text-parchment hover:underline">
      {children}
    </a>
  );
}
