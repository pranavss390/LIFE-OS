"use client";

import { Rise } from "@/components/ui/Rise";
import { undoBar } from "@/components/ui/Feedback";
import { get, put } from "@/lib/aiStore";
import { at, type Action, type Hold, type Story } from "@/lib/front";
import type { Block } from "@/lib/plan";
import { toHHMM } from "@/lib/quickBlock";
import { cn, uid } from "@/lib/utils";
import { PressPicture, type SceneName } from "./PressPicture";

/** Put an hour aside: it drops into the day, and can be taken straight back out. */
function hold(h: Hold, today: string) {
  const id = uid();
  put("schedule", [...get<Block[]>("schedule", []), { id, title: h.title, start: toHHMM(h.start), end: toHHMM(h.end), date: today, category: "study" } satisfies Block]);
  undoBar(`${at(h.start)} to ${at(h.end)} is held for “${h.title}”`, () => put("schedule", get<Block[]>("schedule", []).filter((b) => b.id !== id)));
}

function Actions({ actions, today }: { actions: Action[]; today: string }) {
  return (
    <div className="mt-6 flex flex-col gap-x-6 gap-y-3 sm:flex-row sm:flex-wrap sm:items-center">
      {actions.slice(0, 2).map((a, i) =>
        a.hold || a.do ? (
          <button key={a.label} type="button" className={i ? "link py-2 text-center sm:text-left" : "btn btn-gold min-h-[50px] px-5 text-[15px]"} onClick={() => (a.do ? a.do() : hold(a.hold!, today))}>
            {a.label}
          </button>
        ) : (
          <a key={a.label} href={a.href} className={i ? "link py-2 text-center sm:text-left" : "btn btn-gold min-h-[50px] px-5 text-[15px]"}>
            {a.label}
          </a>
        ),
      )}
    </div>
  );
}

/** How a chapter opens: a picture that runs off the page, and the one thing worth knowing now. */
export function Lead({ scene, now, today, story, short }: { scene: SceneName; now: Date | null; today: string; story: Pick<Story, "headline" | "standfirst" | "actions"> | null; short?: boolean }) {
  const headline = story?.headline ?? "\u00a0";
  const size = headline.length <= 44 ? 1 : headline.length <= 70 ? 0.8 : 0.6;
  const longest = Math.max(8, ...headline.split(/\s+/).map((w) => w.length));
  return (
    <div className={cn("relative -mx-4 sm:-mx-6 md:mx-0 md:flex md:items-start md:justify-end", short ? "md:min-h-[clamp(300px,27vw,390px)]" : "md:min-h-[clamp(400px,38vw,548px)]")}>
      <div className={cn("relative md:absolute md:inset-y-0 md:left-[calc((100%-100vw)/2)] md:h-auto md:max-h-none md:w-[calc((100vw-100%)/2+57%)]", short ? "h-[52vw] max-h-[320px]" : "h-[70vw] max-h-[420px]")}>
        {now && <PressPicture key={scene} scene={scene} now={now} className="absolute inset-0 h-full w-full" />}
      </div>
      <article className="relative px-4 sm:px-6 md:w-[45.5%] md:px-0 md:pb-6 md:pt-7">
        <Rise key={headline} text={headline} className="lead-type font-headline" style={{ ["--size" as string]: size * (short ? 0.86 : 1), ["--longest" as string]: longest }} />
        <p className="mt-5 min-h-[2.7em] max-w-[30em] text-[19px] leading-[1.38] md:text-[21px]">{story?.standfirst}</p>
        {story && <Actions actions={story.actions} today={today} />}
      </article>
    </div>
  );
}
