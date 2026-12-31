import type { Task } from "@/components/command/PriorityTasks";
import type { Issue } from "@/lib/late";
import { atHalf } from "@/lib/front";
import { parseKey, type Block } from "@/lib/plan";
import { cn, toMinutes } from "@/lib/utils";
import { PressPicture } from "./PressPicture";

/** What goes on paper: a day to carry, a week, a bound term. Always black on white, sized in millimetres. */

export type Page = Pick<Issue, "headline" | "standfirst" | "scene"> & { day: string; line?: string };
const long = (k: string) => parseKey(k).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
const short = (k: string) => parseKey(k).toLocaleDateString("en-GB", { day: "numeric", month: "long" });

function Plate({ left, right }: { left: string; right: string }) {
  return (
    <>
      <p className="text-center font-blackletter text-[17mm] leading-none">The Sepra</p>
      <p className="mt-[3mm] flex justify-between border-b-[0.25mm] border-t-[0.6mm] border-black py-[1.6mm] font-sans text-[3.2mm] font-semibold">
        <span>{left}</span>
        <span>{right}</span>
      </p>
    </>
  );
}

export function DaySheet({ day, headline, blocks, tasks, now }: { day: string; headline: string; blocks: Block[]; tasks: Task[]; now: Date }) {
  const rows = headline.length <= 32 ? 14 : 12; // a second line of headline takes the room of two
  const col = "border-b-[0.2mm] border-black/40 h-[9.4mm] flex items-center gap-[2mm] text-[3.9mm] leading-tight";
  const head = "mb-[1.5mm] font-headline text-[6.4mm] leading-none";
  const cut = "line-clamp-2 min-w-0 flex-1 [overflow-wrap:anywhere]";
  return (
    <article className="press-page">
      <Plate left={long(day)} right="Printed for one reader" />
      <h1 className={cn("mt-[6mm] font-headline font-normal leading-[0.98]", headline.length < 44 ? "text-[14mm]" : "text-[10.5mm]")}>{headline}</h1>
      <div className="mt-[5mm] h-[66mm]">
        <PressPicture paper scene="court" now={now} className="h-full w-full" />
      </div>
      <div className="mt-[5mm] grid grid-cols-3 gap-[7mm]">
        <section>
          <h2 className={head}>The day</h2>
          {Array.from({ length: rows }, (_, i) => blocks[i]).map((b, i) => (
            <p key={i} className={col}>
              {b && (
                <>
                  <span className="w-[15mm] shrink-0 font-sans text-[3.2mm]">{atHalf(toMinutes(b.start))}</span>
                  <span className={cut}>{b.title}</span>
                </>
              )}
            </p>
          ))}
        </section>
        <section>
          <h2 className={head}>To do</h2>
          {Array.from({ length: rows }, (_, i) => tasks[i]).map((t, i) => (
            <p key={i} className={col}>
              <span className="h-[3.6mm] w-[3.6mm] shrink-0 border-[0.35mm] border-black" />
              <span className={cut}>{t?.text}</span>
            </p>
          ))}
        </section>
        <section>
          <h2 className={head}>By hand</h2>
          {Array.from({ length: rows }, (_, i) => (
            <p key={i} className={col} />
          ))}
        </section>
      </div>
    </article>
  );
}

export function WeekSheet({ pages, title, right }: { pages: Page[]; title: string; right: string }) {
  return (
    <article className="press-page">
      <Plate left={title} right={right} />
      <div className="mt-[5mm] grid grid-cols-2 gap-x-[8mm] gap-y-[4mm]">
        {pages.map((p) => (
          <section key={p.day} className="grid h-[54mm] grid-cols-[34mm_1fr] content-start gap-x-[4mm] border-b-[0.2mm] border-black/40">
            <PressPicture paper scene={p.scene} now={new Date(`${p.day}T14:00:00`)} className="h-[26mm] w-[34mm]" />
            <div className="min-w-0">
              <p className="font-sans text-[3mm] font-semibold">{long(p.day)}</p>
              <h2 className="mt-[1mm] line-clamp-4 font-headline text-[5.6mm] font-normal leading-[1.02] [overflow-wrap:anywhere]">{p.headline}</h2>
            </div>
            <p className="col-span-2 mt-[2mm] line-clamp-3 text-[3.9mm] leading-[1.3] [overflow-wrap:anywhere]">{p.line || p.standfirst}</p>
          </section>
        ))}
      </div>
    </article>
  );
}

/** A cover, then a page for each week. */
export function BoundSheets({ weeks, name }: { weeks: Page[][]; name: string }) {
  const all = weeks.flat();
  const days = `${all.length} ${all.length === 1 ? "day" : "days"} in print`;
  return (
    <>
      <article className="press-page flex flex-col">
        <p className="mt-[24mm] text-center font-blackletter text-[27mm] leading-none">The Sepra</p>
        <div className="mt-[14mm] h-[105mm]">
          <PressPicture paper scene="court" now={new Date(`${all[0].day}T16:00:00`)} className="h-full w-full" />
        </div>
        <h1 className="mt-[12mm] text-center font-headline text-[15mm] font-normal leading-none">{name}</h1>
        <p className="mt-[5mm] text-center text-[5.4mm]">
          {short(all[0].day)} to {short(all[all.length - 1].day)}. {days}.
        </p>
      </article>
      {weeks.map((w) => (
        <WeekSheet key={w[0].day} pages={w} title={w.length > 1 ? `${short(w[0].day)} to ${short(w[w.length - 1].day)}` : long(w[0].day)} right={name} />
      ))}
    </>
  );
}
