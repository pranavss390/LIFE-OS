import type { Metadata } from "next";
import { InfoPage, JsonLd } from "@/components/layout/InfoPage";
import { FOUNDER_DESCRIPTION, founder, graph, organization } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: "Pranav S, Founder of Sepra" },
  description: FOUNDER_DESCRIPTION,
  alternates: { canonical: "/founder" },
  openGraph: { type: "profile", url: "/founder", title: "Pranav S, Founder of Sepra", description: FOUNDER_DESCRIPTION },
};

const FACTS: [string, string][] = [
  ["Founder of", "Sepra (Sepra OS)"],
  ["Studying", "B.A. LL.B. (Hons.), second year"],
  ["University", "National Law School of India University (NLSIU), Bengaluru"],
  ["Known for", "The Shark Fish Theory"],
  ["Also", "Philanthropist and philosopher"],
];

export default function FounderPage() {
  return (
    <>
      <JsonLd data={graph(founder, organization)} />
      <InfoPage eyebrow="The masthead · Founder" title="Pranav S" deck="Founder of Sepra.">
        <p>
          Pranav S is the founder of Sepra, the personal operating system laid out like a newspaper. Sepra gives a student&apos;s day the order of
          a front page: the day&apos;s programme hour by hour, classes and attendance, case briefs and reading, training, and a quiet hour for the
          mind.
        </p>
        <p>
          Pranav is a second-year B.A. LL.B. (Hons.) student at the National Law School of India University (NLSIU), Bengaluru, a philanthropist,
          and a philosopher known for the Shark Fish Theory.
        </p>
        <dl className="grid grid-cols-[minmax(0,9rem)_1fr] gap-x-6 pt-6 text-[20px]">
          {FACTS.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="py-2 font-sans text-[15px] font-semibold text-parchment-dim">{k}</dt>
              <dd className="py-1.5">{v}</dd>
            </div>
          ))}
        </dl>
      </InfoPage>
    </>
  );
}
