import type { Metadata } from "next";
import { LegalPage, Mailto, Part } from "@/components/layout/Legal";
import { fact, legalRobots } from "@/lib/legal";

const description = "How to reach the people who make Sepra.";
export const metadata: Metadata = { title: { absolute: "Contact · Sepra" }, description, alternates: { canonical: "/contact" }, robots: legalRobots };

export default function ContactPage() {
  return (
    <LegalPage title="Contact" deck="A person reads what you send.">
      <Part title="Write to us">
        <p>
          <Mailto />
        </p>
        <p>
          {fact("name")}
          <br />
          {fact("address")}
        </p>
      </Part>
      <Part title="Something is broken">
        <p>Say what you pressed, what you expected and what happened, and which phone or browser you use. Please leave out passwords, AI keys and Pro codes. We will never ask for them.</p>
      </Part>
      <Part title="Complaints">
        <p>
          Our grievance officer is {fact("grievance")}, at the same address.
        </p>
      </Part>
    </LegalPage>
  );
}
