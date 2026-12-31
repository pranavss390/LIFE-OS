import type { Metadata } from "next";
import { LegalPage, Mailto, Part } from "@/components/layout/Legal";
import { fact, legalRobots } from "@/lib/legal";

const description = "The agreement between you and Sepra, in plain words.";
export const metadata: Metadata = { title: { absolute: "Terms · Sepra" }, description, alternates: { canonical: "/terms" }, robots: legalRobots };

export default function TermsPage() {
  return (
    <LegalPage title="Terms" deck="The agreement between you and Sepra, in plain words.">
      <Part title="Who this is between">
        <p>
          You, and {fact("name")}, {fact("address")}, who runs Sepra. By using Sepra you agree to this page. If you do not agree, please do not use it.
        </p>
      </Part>
      <Part title="What you may do">
        <p>Use Sepra for your own studies and life. You must be 18 or over to have an account. Keep your sign-in to yourself, because what is done with it counts as done by you.</p>
      </Part>
      <Part title="What you write">
        <p>It belongs to you. You let us store and copy it only as far as that is needed to show it to you and keep your devices the same.</p>
      </Part>
      <Part title="Please do not">
        <ul className="list-disc space-y-1.5 pl-6">
          <li>try to reach someone else&apos;s account or entries, or break, overload or get around Sepra&apos;s protections;</li>
          <li>use study rooms to harass anyone, or to share anything unlawful;</li>
          <li>record other people in a study room without their agreement;</li>
          <li>resell Sepra or its Pro codes.</li>
        </ul>
        <p>We may close an account that does these things. Where we can, we will say why first.</p>
      </Part>
      <Part title="Sepra Pro">
        <p>Pro is opened with a code and lasts until the date shown when you enter it. Nothing is charged through Sepra. When Pro ends, your entries stay on your device and you can still download them.</p>
      </Part>
      <Part title="Other services">
        <p>AI features, Gmail and video calls come from other companies and run under their terms, on your own keys and accounts where Sepra asks for them. If they charge you or stop working, that is between you and them.</p>
      </Part>
      <Part title="What to rely on">
        <p>
          Sepra helps you plan. It is not legal, medical or academic advice. Check attendance, dates and deadlines against your college&apos;s own record, and check what an AI feature tells you. Do not rely on a reminder alone for something you cannot miss.
        </p>
        <p>We work to keep Sepra running and your entries safe, but we cannot promise that it will never fail, so keep a backup. To the extent the law allows, we are not liable for losses that come from relying on it. Nothing here takes away rights that the law gives you and that cannot be given up.</p>
      </Part>
      <Part title="Leaving">
        <p>You can stop at any time and delete your account under Settings, Your data. If we ever close Sepra, we will give you notice and time to download your entries.</p>
      </Part>
      <Part title="Law">
        <p>
          The law of India applies, and the courts of {fact("city")} hear any dispute. Please write to <Mailto /> first. Most things can be put right that way.
        </p>
      </Part>
    </LegalPage>
  );
}
