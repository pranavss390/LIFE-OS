import { PAGES } from "@/lib/pages";
import type { ReactNode } from "react";
import { Mark } from "@/components/ui/Mark";

/** A plain printed page (About, Founder): server-rendered so search engines read it in full. */
export function InfoPage({ eyebrow, title, deck, children }: { eyebrow: string; title: string; deck: string; children: ReactNode }) {
  return (
    <div className="relative z-10 mx-auto max-w-3xl px-5 pb-20 pt-8 sm:px-8">
      <header>
        <a href="/" className="inline-flex items-center gap-3 font-blackletter text-[32px] leading-none hover:text-gold">
          <Mark className="h-9 w-9" /> The Sepra
        </a>
      </header>
      <main className="pt-14">
        <p className="eyebrow mb-2">{eyebrow}</p>
        <h1 className="font-headline text-[56px] leading-[0.92] sm:text-[92px]">{title}</h1>
        <p className="mt-5 text-[24px] leading-snug text-parchment-dim">{deck}</p>
        <div className="mt-12 space-y-5 text-[19px] leading-relaxed">{children}</div>
      </main>
      <footer className="mt-16 font-sans text-[15px] font-semibold text-parchment-dim">
        <a href="/" className="btn-gold">
          Open Sepra
        </a>
        <nav aria-label="About Sepra" className="mt-8 flex flex-wrap gap-x-6 border-t border-parchment/20 pt-4">
          {PAGES.map(([name, href]) => (
            <a key={href} href={href} className="inline-block py-2.5 hover:text-gold">
              {name}
            </a>
          ))}
        </nav>
      </footer>
    </div>
  );
}

export function JsonLd({ data }: { data: object }) {
  // "<" escaped so text in the data can never close the script tag
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
