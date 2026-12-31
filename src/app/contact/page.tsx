import type { Metadata } from "next";
import { LegalPage, Reach, Part } from "@/components/layout/Legal";
import { LEGAL } from "@/lib/legal";

const description = "How to reach the people who make Sepra.";
export const metadata: Metadata = { title: { absolute: "Contact · Sepra" }, description, alternates: { canonical: "/contact" } };

export default function ContactPage() {
  return (
    <LegalPage title="Contact" deck="A person answers.">
      <Part title="Reach us">
        <p>
          <Reach />
        </p>
        <p>
          {LEGAL.name}, Sepra
        </p>
      </Part>
      <Part title="Something is broken">
        <p>Say what you pressed, what you expected and what happened, and which phone or browser you use. Please leave out passwords, AI keys and Pro codes. We will never ask for them.</p>
      </Part>
      <Part title="Complaints">
        <p>
          Our grievance officer is {LEGAL.name}, at the same address.
        </p>
      </Part>
    </LegalPage>
  );
}
