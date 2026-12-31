"use client";

import { PAGES } from "@/lib/pages";
import { useEffect, useRef, useState } from "react";
import { DayStrip } from "@/components/layout/front/DayStrip";
import { PressPicture, type SceneName } from "@/components/layout/front/PressPicture";
import { Mark } from "@/components/ui/Mark";
import { enterAsGuest, SIGN_IN } from "@/lib/entry";
import { readLine, sayLine, stripLine } from "@/lib/firstLine";
import { bestGap, leadStory, type Stretch } from "@/lib/front";
import { cn } from "@/lib/utils";
import { warm } from "./Entry";

/** An example that is still ahead, whatever the hour. */
const example = (h: number) => (h < 14 ? "Moot court at 3" : h < 19 ? "Dinner at 8" : "Class at 10 tomorrow");

/** Nothing here runs for someone whose own paper is about to open instead. */
function useDoorTime() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    if (document.documentElement.dataset.inside !== undefined) return;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function Door() {
  const now = useDoorTime();
  const [typed, setTyped] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const text = typed ?? example(now?.getHours() ?? 9);
  const line = now ? readLine(text, now) : null;
  const minute = now ? now.getHours() * 60 + now.getMinutes() : 0;
  const day = now ? stripLine(line, now) : [];
  const mine = typed !== null && line !== null;
  const size = text.length <= 22 ? 1 : text.length <= 48 ? 0.78 : 0.58;
  const longest = Math.max(8, ...text.split(/\s+/).map((w) => w.length));

  const open = () => enterAsGuest(mine ? typed : "");

  return (
    <div className="relative z-10">
      <header className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 md:py-5 lg:px-8">
        <p className="flex items-center gap-3 font-blackletter text-[28px] leading-none md:text-[38px]">
          <Mark className="h-9 w-9 md:h-11 md:w-11" /> The Sepra
        </p>
        <nav aria-label="Sepra" className="flex items-center gap-7 font-sans text-[15px]">
          <a href="/about" className="tap hidden hover:text-gold sm:block">
            About
          </a>
          <a href={SIGN_IN} className="link" onPointerDown={warm}>
            Sign in
          </a>
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative -mx-4 sm:-mx-6 md:mx-0 md:flex md:min-h-[clamp(430px,40vw,580px)] md:items-start md:justify-end">
            <div className="relative h-[60vw] max-h-[340px] md:absolute md:inset-y-0 md:left-[calc((100%-100vw)/2)] md:h-auto md:max-h-none md:w-[calc((100vw-100%)/2+55%)]">
              {now && <PressPicture scene="court" now={now} className="absolute inset-0 h-full w-full" />}
            </div>
            <form
              className="relative px-4 pt-4 sm:px-6 md:w-[47%] md:px-0 md:pt-6"
              onSubmit={(e) => {
                e.preventDefault();
                open();
              }}
            >
              <h1 className="sr-only">Sepra, a daily paper about your own day</h1>
              <label htmlFor="door-line" className="block font-sans text-[15px] font-normal text-parchment-dim">
                Type anything you have to do. Your paper sets itself.
              </label>
              {/* the line sizes itself: an unseen copy of the words holds the space open */}
              <div className="lead-type relative mt-3 border-b-[3px] border-parchment pb-4 font-headline md:pb-5" style={{ ["--size" as string]: size, ["--longest" as string]: longest }}>
                <span aria-hidden className={cn("block min-h-[1em] whitespace-pre-wrap [overflow-wrap:anywhere]", focused ? "invisible" : "text-parchment")}>
                  {text || " "}
                  <i className="door-caret" />
                </span>
                <textarea
                  id="door-line"
                  ref={box}
                  rows={1}
                  maxLength={120}
                  value={text}
                  autoComplete="off"
                  enterKeyHint="done"
                  className={cn("absolute inset-0 h-full w-full resize-none overflow-hidden bg-transparent p-0 outline-none [font:inherit] [letter-spacing:inherit] [line-height:inherit] [overflow-wrap:anywhere] [text-wrap:inherit]", !focused && "text-transparent")}
                  onFocus={(e) => {
                    setFocused(true);
                    warm();
                    if (typed === null) e.currentTarget.select();
                  }}
                  onBlur={() => {
                    setFocused(false);
                    if (typed?.trim() === "") setTyped(null);
                  }}
                  onChange={(e) => setTyped(e.target.value.replace(/\n/g, " "))}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    if (mine) open();
                  }}
                />
              </div>
              <p className="mt-5 min-h-[2.76em] text-[19px] leading-[1.38] md:text-[22px]" aria-live="polite">
                {now && sayLine(line, now)}
              </p>
              <div className="mt-6 flex flex-col items-stretch gap-x-7 gap-y-3 sm:flex-row sm:items-center">
                <button type="submit" className="btn btn-gold min-h-[52px] px-6 text-[16px] sm:min-w-[11.5em]" onPointerDown={warm} onPointerEnter={warm}>
                  {mine ? "Keep this paper" : "Start my paper"}
                </button>
                <button type="button" className="link self-center py-2" onClick={() => document.getElementById("a-full-day")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}>
                  See a full day
                </button>
              </div>
              <p className="mt-5 pb-2 font-sans text-[15px] text-parchment-dim">No account. It stays on this device until you say otherwise.</p>
            </form>
          </div>
          <div className="mt-6 min-h-[64px] md:min-h-[130px]">{now && <DayStrip day={day} gap={bestGap(day, minute)} due={[]} now={minute} href={null} />}</div>
        </section>
        <FullDay />
        <Inside />
        <Plain onStart={() => (window.scrollTo({ top: 0 }), box.current?.focus())} />
      </main>
      <footer className="mx-auto max-w-7xl px-4 py-8 font-sans text-[15px] sm:px-6 lg:px-8">
        <div className="flex flex-wrap gap-x-7 gap-y-1 border-t border-parchment/20 pt-5">
          {PAGES.map(([name, href]) => (
            <a key={href} href={href} className="tap py-2 hover:text-gold">
              {name}
            </a>
          ))}
        </div>
      </footer>
    </div>
  );
}

const T = (h: number, m = 0) => h * 60 + m;
const block = (title: string, category: Stretch["category"], start: number, end: number): Stretch => ({ id: title, title, category, start, end, past: false, now: false });
const SAMPLE = [block("Evidence", "class", T(9), T(10)), block("Contracts", "class", T(10, 10), T(11, 10)), block("Torts", "class", T(14), T(15)), block("Push day", "body", T(18), T(19))];
const SAMPLE_NOW = T(8, 20);
const SAMPLE_DUE = { id: "memo", title: "Moot memorial", at: T(17) };
/** Written by the same rules as every reader's own page. */
const STORY = leadStory({
  now: SAMPLE_NOW,
  today: "2026-01-06",
  tomorrow: "2026-01-07",
  day: SAMPLE,
  dates: [{ id: "memo", kind: "submission", title: SAMPLE_DUE.title, start: "2026-01-06", time: "17:00" }],
  courses: [],
  target: 75,
  tasks: [],
  focus: 25,
});

function FullDay() {
  return (
    <section id="a-full-day" className="mx-auto mt-16 max-w-7xl scroll-mt-6 px-4 sm:px-6 md:mt-24 lg:px-8">
      <p className="font-sans text-[15px] text-parchment-dim">An example: a law student&apos;s Tuesday, at 8:20 in the morning</p>
      <div className="gap-x-16 md:grid md:grid-cols-[1.25fr_1fr] md:items-end">
      <h2 className="mt-3 text-balance font-headline text-[clamp(40px,6vw,84px)] font-normal leading-[0.96]">{STORY.headline}</h2>
      <p className="mt-5 text-[19px] leading-[1.38] md:text-[22px]">{STORY.standfirst} Sepra worked that out from the timetable and one due date. You only told it those.</p>
      </div>
      <div className="mt-8">
        <DayStrip day={SAMPLE} gap={bestGap(SAMPLE, SAMPLE_NOW, SAMPLE_DUE.at)} due={[SAMPLE_DUE]} now={SAMPLE_NOW} href={null} />
      </div>
    </section>
  );
}

const CHAPTERS: { scene: SceneName; title: string; says: string }[] = [
  { scene: "books", title: "Studies", says: "Your timetable and every class in it, how many you can still miss, case briefs, a reading list, flashcards and a focus timer." },
  { scene: "note", title: "Notes", says: "A notebook for each course, with a page that takes the whole screen when you write." },
  { scene: "bell", title: "Health", says: "Training by the week, water and habits, and recipes saved from the reels you were going to cook." },
  { scene: "bowl", title: "Mind", says: "Breathing you can follow, a morning and evening journal, and your life counted in weeks." },
];

/** A picture that is only fetched and printed once it is nearly on screen. */
function Still({ scene, className }: { scene: SceneName; className: string }) {
  const [now, setNow] = useState<Date | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current) return;
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && (setNow(new Date()), seen.disconnect()), { rootMargin: "300px" });
    seen.observe(box.current);
    return () => seen.disconnect();
  }, []);
  return (
    <div ref={box} className={cn("relative", className)}>
      {now && <PressPicture scene={scene} now={now} className="absolute inset-0 h-full w-full" />}
    </div>
  );
}

function Inside() {
  const [first, ...rest] = CHAPTERS;
  return (
    <section className="mx-auto mt-20 max-w-7xl px-4 sm:px-6 md:mt-28 lg:px-8" aria-label="What is inside">
      <div className="items-center gap-12 border-t-[3px] border-parchment pt-6 md:grid md:grid-cols-[1.35fr_1fr]">
        <Still scene={first.scene} className="h-[62vw] md:h-[420px]" />
        <div>
          <h2 className="font-headline text-[clamp(48px,7vw,96px)] font-normal leading-none">{first.title}</h2>
          <p className="mt-4 text-[20px] leading-[1.4] md:text-[23px]">{first.says}</p>
        </div>
      </div>
      <div className="mt-14 grid gap-x-12 gap-y-14 md:grid-cols-3">
        {rest.map((c) => (
          <div key={c.title}>
            <Still scene={c.scene} className="h-[56vw] md:h-[230px]" />
            <h2 className="mt-3 font-headline text-[42px] font-normal leading-none">{c.title}</h2>
            <p className="mt-3 text-[19px] leading-[1.42]">{c.says}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

const ANSWERS: [string, string][] = [
  ["Where does my writing go?", "Into this browser, on this device. Without an account nothing you write is sent to Sepra. You can save a copy as a file whenever you like."],
  ["What does it cost?", "Nothing to use. Flashcards, the focus timer, body metrics, mood check-ins, Memento Mori, email reminders and copying between your devices need a Pro code, which comes from the person who runs Sepra."],
  ["Does AI write my page?", "No. The headline is chosen by plain rules from your own plan. An assistant is there if you want one, and it uses an AI key that you add yourself."],
];

function Plain({ onStart }: { onStart: () => void }) {
  return (
    <section className="mx-auto mt-20 max-w-7xl px-4 sm:px-6 md:mt-28 lg:px-8" aria-label="Before you start">
      <dl className="grid gap-x-12 gap-y-9 border-t-[3px] border-parchment pt-7 md:grid-cols-3">
        {ANSWERS.map(([q, a]) => (
          <div key={q}>
            <dt className="font-headline text-[28px] leading-[1.05]">{q}</dt>
            <dd className="mt-3 text-[18px] leading-[1.45] text-parchment-dim">{a}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-14">
        <button type="button" className="btn btn-gold min-h-[52px] px-6 text-[16px]" onClick={onStart}>
          Type your first line
        </button>
      </p>
    </section>
  );
}
