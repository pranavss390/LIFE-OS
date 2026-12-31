"use client";

import { PressPicture } from "@/components/layout/front/PressPicture";
import { Segmented } from "@/components/ui/Segmented";
import { useNow } from "@/hooks/useNow";
import { inWords } from "@/lib/desk";
import { atHalf } from "@/lib/front";
import { cn, formatClock } from "@/lib/utils";
import { usePomodoro } from "./PomodoroTimer";

/** The timer: a clock, the minutes as large as the page allows, and nothing else to look at. */
export function Pomodoro() {
  const { mode, remaining, running, durations, completedToday, setMode, toggle, reset } = usePomodoro();
  const now = useNow(30_000);
  const total = durations[mode] * 60;
  const progress = 1 - remaining / total;
  const ends = now ? new Date(now.getTime() + remaining * 1000) : null;
  const end = ends ? atHalf(ends.getHours() * 60 + ends.getMinutes()) : "";
  const say = running ? (mode === "focus" ? `A break at ${end}` : `Back to work at ${end}`) : mode === "focus" ? "One thing, until the time runs out" : "Stand up, look at something far away";

  return (
    <section aria-label="Timer" className="relative -mx-4 sm:-mx-6 md:mx-0 md:flex md:min-h-[clamp(460px,42vw,600px)] md:items-center md:justify-end">
      <div className="relative h-[64vw] max-h-[340px] md:absolute md:inset-y-0 md:left-[calc((100%-100vw)/2)] md:h-auto md:max-h-none md:w-[calc((100vw-100%)/2+50%)]">
        {now && <PressPicture scene="clock" now={now} className="absolute inset-0 h-full w-full" />}
      </div>
      <div className="relative px-4 sm:px-6 md:w-[52%] md:px-0">
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: "focus", label: "Focus" },
            { value: "short", label: "Short break" },
            { value: "long", label: "Long break" },
          ]}
        />
        <p className="-ml-[0.03em] mt-3 font-headline text-[clamp(116px,39vw,190px)] leading-[0.86] tracking-[-0.03em] tabular md:text-[clamp(150px,17.5vw,264px)]" role="timer" aria-label={`${formatClock(remaining)} left`}>
          {formatClock(remaining)}
        </p>
        <div className="mt-6 h-2 bg-obsidian-600" aria-hidden>
          <div className={cn("h-full origin-left transition-transform duration-300 ease-linear", mode === "focus" ? "bg-gold" : "bg-racing-500")} style={{ transform: `scaleX(${progress})` }} />
        </div>
        <p className="mt-4 text-[21px] leading-snug">{say}</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <button className="btn-gold min-h-[50px] min-w-[136px] px-6" onClick={toggle}>
            {running ? "Pause" : progress > 0 ? "Carry on" : mode === "focus" ? "Start" : "Start the break"}
          </button>
          {(running || progress > 0) && (
            <button className="link py-2" onClick={reset}>
              Start again
            </button>
          )}
          <button className="link py-2" onClick={() => setMode(mode === "focus" ? "short" : "focus")}>
            {mode === "focus" ? "Skip to a break" : "Back to work"}
          </button>
        </div>
        <p className="mt-6 font-sans text-[14px] text-parchment-dim">
          {completedToday ? `${completedToday} ${completedToday === 1 ? "session" : "sessions"} today, ${completedToday * durations.focus} minutes.` : "No sessions yet today."} {completedToday % 4 ? `${4 - (completedToday % 4) === 1 ? "One" : inWords(4 - (completedToday % 4)).replace(/^./, (c) => c.toUpperCase())} more until a long break. ` : ""}
          <a href="#settings-studies" className="font-semibold text-parchment underline underline-offset-4 hover:text-gold">
            Change the lengths
          </a>
        </p>
      </div>
    </section>
  );
}
