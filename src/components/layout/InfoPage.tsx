import type { ReactNode } from "react";

/** A plain printed page (About, Founder): server-rendered so search engines read it in full. */
export function InfoPage({ eyebrow, title, deck, children }: { eyebrow: string; title: string; deck: string; children: ReactNode }) {
  return (
    <div className="relative z-10 mx-auto max-w-3xl px-5 pb-20 pt-8 sm:px-8">
      <header className="border-b-[3px] border-double border-parchment pb-3 text-center">
        <a href="/" className="font-blackletter text-[56px] leading-none sm:text-[72px]">
          The Sepra
        </a>
      </header>
      <main className="pt-10">
        <p className="eyebrow mb-2">{eyebrow}</p>
        <h1 className="font-display text-[44px] font-extrabold leading-[0.95] tracking-[-0.03em] sm:text-[58px]">{title}</h1>
        <p className="mt-4 font-display text-[21px] italic leading-snug text-parchment-dim">{deck}</p>
        <div className="mt-8 space-y-5 border-t border-parchment pt-6 font-display text-[18px] leading-relaxed">{children}</div>
      </main>
      <footer className="mt-14 border-t border-parchment pt-3 font-sans text-[13px] font-semibold text-parchment-dim">
        <a href="/" className="hover:text-gold">
          Open Sepra OS
        </a>
      </footer>
    </div>
  );
}

export function JsonLd({ data }: { data: object }) {
  // "<" escaped so text in the data can never close the script tag
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
