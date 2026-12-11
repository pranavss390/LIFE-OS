"use client";

import { motion } from "framer-motion";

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
          <motion.p
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5 }}
            className="eyebrow mb-2"
          >
            Chapter {numeral}
          </motion.p>
          <h1 className="font-display text-4xl font-medium leading-none tracking-tight text-parchment md:text-5xl">
            {title}
          </h1>
          {subtitle && <p className="mt-3 max-w-xl font-serif text-lg italic text-parchment-dim">{subtitle}</p>}
        </div>
        {right}
      </div>
      <div className="gold-rule mt-6" />
    </header>
  );
}
