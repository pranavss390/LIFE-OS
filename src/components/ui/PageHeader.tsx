"use client";

export function PageHeader({
  numeral,
  title,
  subtitle,
  right,
}: {
  numeral: string;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <header className="mb-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-2 text-gold">Ch. {numeral}</p>
          <h1 className="font-display text-4xl leading-none tracking-[-0.025em] text-parchment md:text-5xl">
            {title}
          </h1>
          {subtitle && <p className="mt-3 max-w-xl text-base text-parchment-muted">{subtitle}</p>}
        </div>
        {right}
      </div>
      <div className="gold-rule mt-6" />
    </header>
  );
}
