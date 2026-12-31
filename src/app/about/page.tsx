import type { Metadata } from "next";
import { InfoPage, JsonLd } from "@/components/layout/InfoPage";
import { SITE_URL, graph, organization, website } from "@/lib/site";

const description =
  "What Sepra does: a newspaper-style personal operating system for students to plan the day, track classes and attendance, brief cases, keep notes, train, and meditate.";

export const metadata: Metadata = {
  title: { absolute: "About Sepra" },
  description,
  alternates: { canonical: "/about" },
  openGraph: { type: "website", url: "/about", title: "About Sepra", description },
};

const CHAPTERS: { numeral: string; title: string; href: string; sections: [string, string][] }[] = [
  {
    numeral: "I",
    title: "Today",
    href: "/#command",
    sections: [
      ["Overview", "today's edition: what is on now, the day's programme, the leading priorities and the notices ahead"],
      ["Schedule", "any day hour by hour, or the whole week with its dates; tick blocks off and see where your time went; upload a class timetable and let the AI fill the week"],
      ["Priorities", "what comes first, what comes soon, and what can wait; reminders by alert, email or webhook sit alongside"],
      ["College Mail", "for invited testers: your college inbox summarised, with the schedule changes it asks for"],
      ["Back Issues", "every day you finished, kept as its own front page, to read again or print"],
    ],
  },
  {
    numeral: "II",
    title: "Studies & Legal Scholarship",
    href: "/#studies",
    sections: [
      ["Classes", "the weekly timetable, the next class, and what happened in every one"],
      ["Attendance", "every course against the requirement, what you can still miss, and a one-tap DigiCampus sync"],
      ["Cases & Authorities", "briefs by facts, issue, holding and reasoning, beside a private repository of citations and why they matter"],
      ["Reading List", "casebooks, treatises and articles, page by page"],
      ["Flashcards", "spaced recitation until doctrine becomes reflex"],
      ["Focus", "focused study sessions, alone or together in a study room with video"],
    ],
  },
  {
    numeral: "III",
    title: "Notes",
    href: "/#notes",
    sections: [
      ["Notebook", "notes course by course and page by page, with full-screen writing"],
      ["Inbox", "thoughts jotted from any page, waiting to be filed to a course"],
    ],
  },
  {
    numeral: "IV",
    title: "Health & Training",
    href: "/#health",
    sections: [
      ["Training", "plan the split, log the lifts, watch the numbers climb"],
      ["Daily", "small daily disciplines and your water, ticked off in one place"],
      ["Recipes", "reels and posts you want to cook, turned into recipes you can follow"],
      ["Metrics", "weight, body composition, heart and sleep over time"],
    ],
  },
  {
    numeral: "V",
    title: "Mind & Meditation",
    href: "/#mind",
    sections: [
      ["Meditate", "guided breathing with ambient sound"],
      ["Stoic Journal", "a morning intention and an evening review"],
      ["Check-in", "mood check-ins through the day"],
      ["Memento Mori", "your life in weeks"],
    ],
  },
];

export default function AboutPage() {
  return (
    <>
      <JsonLd
        data={graph(organization, website, {
          "@type": "WebApplication",
          name: "Sepra",
          url: SITE_URL,
          applicationCategory: "ProductivityApplication",
          operatingSystem: "Any (web browser)",
          description,
          publisher: { "@id": organization["@id"] },
        })}
      />
      <InfoPage eyebrow="About this paper" title="About Sepra" deck="A personal operating system for study, body and mind, printed like a newspaper.">
        <p>
          Sepra is a personal operating system for students, laid out like a newspaper front page. It opens on today&apos;s edition: what is on
          now, the day&apos;s programme hour by hour, your leading priorities and the notices ahead, such as the next class, a term paper or the
          end-term exams. Five chapters cover study, notes, the body and the mind.
        </p>
        {CHAPTERS.map((c) => (
          <section key={c.numeral}>
            <h2 className="mt-10 font-headline text-[38px] font-normal leading-none">
              <a href={c.href} className="hover:text-gold">
                {c.title}
              </a>
            </h2>
            <ul className="mt-2 space-y-1.5">
              {c.sections.map(([name, what]) => (
                <li key={name}>
                  <span className="font-semibold">{name}</span>: {what}.
                </li>
              ))}
            </ul>
          </section>
        ))}
        <section>
          <h2 className="mt-10 font-headline text-[38px] font-normal leading-none">Your data</h2>
          <p className="mt-2">
            You can start without an account, and what you write is kept on your own device. Sepra Pro adds sync across devices and unlocks the extra
            sections, such as Reminders, Flashcards and study rooms. The paper comes in five editions (Newsprint, Sepia, Salmon, Blue ink
            and Mono), each with a day and a night printing that follow your device.
          </p>
        </section>
        <p className="text-[15px] text-parchment-dim">
          Sepra is made in Bengaluru by <a href="/founder" className="underline underline-offset-2 hover:text-gold">Pranav S</a>.
        </p>
      </InfoPage>
    </>
  );
}
