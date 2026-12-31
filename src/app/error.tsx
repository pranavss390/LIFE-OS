"use client";

import { Broken } from "@/components/ui/Guard";
import { Mark } from "@/components/ui/Mark";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-3xl px-5 pt-8 sm:px-8">
      <a href="/" className="inline-flex items-center gap-3 font-blackletter text-[32px] leading-none">
        <Mark className="h-9 w-9" /> The Sepra
      </a>
      <Broken title="Sepra could not open" retry={reset} />
    </main>
  );
}
