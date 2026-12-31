import type { Metadata } from "next";
import { LostPicture } from "@/components/layout/LostPicture";
import { Mark } from "@/components/ui/Mark";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-5 sm:px-6 lg:px-8">
      <a href="/" className="inline-flex items-center gap-3 font-blackletter text-[30px] leading-none hover:text-gold">
        <Mark className="h-9 w-9" /> The Sepra
      </a>
      <div className="mt-8 grid items-center gap-x-14 gap-y-8 md:grid-cols-[1.1fr_1fr]">
        <LostPicture />
        <div>
          <h1 className="font-headline text-[56px] font-normal leading-[0.94] md:text-[80px]">There is no page at this address</h1>
          <p className="mt-5 max-w-[28em] text-[20px] leading-snug text-parchment-dim">The link may be old or mistyped. Nothing you have saved is affected.</p>
          <a href="/" className="btn-gold mt-7 inline-flex min-h-[50px] px-5">
            Go to the front page
          </a>
        </div>
      </div>
    </main>
  );
}
