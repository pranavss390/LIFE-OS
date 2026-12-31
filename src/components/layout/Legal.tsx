import type { ReactNode } from "react";
import { InfoPage } from "@/components/layout/InfoPage";
import { fact, LEGAL } from "@/lib/legal";

export function LegalPage({ title, deck, children }: { title: string; deck: string; children: ReactNode }) {
  return (
    <InfoPage eyebrow={`Last changed ${LEGAL.updated}`} title={title} deck={deck}>
      {children}
    </InfoPage>
  );
}

export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="pt-5">
      <h2 className="font-headline text-[34px] font-normal leading-none">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

export function Mailto() {
  return LEGAL.email ? (
    <a href={`mailto:${LEGAL.email}`} className="link">
      {LEGAL.email}
    </a>
  ) : (
    <strong>{fact("email")}</strong>
  );
}
