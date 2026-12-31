import type { Metadata } from "next";
import { LegalPage, Mailto, Part } from "@/components/layout/Legal";
import { fact, legalRobots } from "@/lib/legal";

const description = "What Sepra keeps, where it is kept, who else is involved, and how to take it back.";
export const metadata: Metadata = { title: { absolute: "Privacy · Sepra" }, description, alternates: { canonical: "/privacy" }, robots: legalRobots };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy" deck="What you write is yours. This page says where it is, and who else is ever involved.">
      <Part title="The short version">
        <ul className="list-disc space-y-1.5 pl-6">
          <li>Without an account, everything you write stays in your own browser. We never receive it.</li>
          <li>With Sepra Pro, your entries are copied to your account so your other devices have them.</li>
          <li>There are no adverts and no visitor tracking, and we do not sell anything about you.</li>
          <li>You can download everything at any time, and delete your account yourself.</li>
        </ul>
      </Part>
      <Part title="Who is responsible">
        <p>
          Sepra is run by {fact("name")}, {fact("address")}. Write to <Mailto /> about anything on this page.
        </p>
      </Part>
      <Part title="What is kept, and where">
        <p>
          <strong>On your device.</strong> Your schedule, tasks, classes, notes, journal, health entries, settings and any AI key you link are saved in your browser. Clearing the browser&apos;s data removes them, so keep a backup.
        </p>
        <p>
          <strong>With an account.</strong> We keep your email address, a scrambled form of your password if you set one, and whether you have Pro. This is held for us by Supabase, on servers in Mumbai, India.
        </p>
        <p>
          <strong>With Pro.</strong> A copy of your entries is kept in your account, including health, mood and journal entries, your settings and the AI keys you linked. The connection is encrypted and the database gives entries only to the account that wrote them. It is not end-to-end encrypted, which means that the people who run the database could technically reach it. We do not read your entries.
        </p>
        <p>
          <strong>Reminders.</strong> A reminder that has to reach you while Sepra is closed is kept on the server with its title, note and time. Emailed reminders are sent through Resend. Alerts go through the notification service of your browser&apos;s maker. If you set up a webhook, your browser sends the reminder to the address you gave.
        </p>
        <p>
          <strong>Study rooms.</strong> While you are in a public room, other members see the name you chose, the room and whether you are focusing. Video calls run on 8x8, which handles the sound and picture. We do not record them.
        </p>
      </Part>
      <Part title="AI features">
        <p>
          AI features work only after you link your own key from Google Gemini, Groq, OpenRouter or DeepSeek. What you ask, and the entries needed to answer, go straight from your browser to the service you chose, under that service&apos;s terms. They do not pass through our servers. If you never link a key, nothing is sent.
        </p>
      </Part>
      <Part title="College Mail and Google">
        <p>
          College Mail is optional. If you connect Gmail, Sepra asks for permission to read your mail and nothing else. Your browser fetches recent messages straight from Google and sends them to the AI service you linked to be summarised. The summary stays in that browser. Mail and your Google sign-in are never sent to our servers, and disconnecting clears both.
        </p>
        <p>
          Sepra&apos;s use of information received from Google APIs will adhere to the{" "}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" className="link">
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements.
        </p>
      </Part>
      <Part title="Running the site">
        <p>
          The site is served by Vercel, which records ordinary connection details, such as your IP address, to keep it running and safe. If a part of Sepra breaks, your browser sends us a short fault report: the kind of fault, where in our code it happened and which section was open. It never includes anything you wrote, or who you are.
        </p>
        <p>We set no advertising or tracking cookies. The browser storage we use is what keeps your entries and your sign-in.</p>
      </Part>
      <Part title="How long it is kept">
        <p>
          Entries on your device stay until you erase them. Entries in your account stay until you delete them or the account. Deleting the account removes your entries, reminders, alert addresses and Pro record from the live database straight away. Copies in the database&apos;s routine backups go as those backups expire.
        </p>
      </Part>
      <Part title="Your choices">
        <p>
          You can see and correct everything inside Sepra. Under Settings, Your data, you can download a backup, erase this device, or delete your account. You may also ask us what we hold about you, ask us to correct or erase it, withdraw your consent, or name someone to act for you if you die or cannot act yourself. Write to <Mailto />.
        </p>
      </Part>
      <Part title="Age">
        <p>Sepra accounts are for people aged 18 and over.</p>
      </Part>
      <Part title="Complaints">
        <p>
          Our grievance officer is {fact("grievance")}, at <Mailto /> or the address above. If you are not satisfied with the answer, you may complain to the Data Protection Board of India.
        </p>
      </Part>
      <Part title="Changes">
        <p>If this page changes in a way that affects what happens to your entries, we will say so in Sepra before it takes effect.</p>
      </Part>
    </LegalPage>
  );
}
