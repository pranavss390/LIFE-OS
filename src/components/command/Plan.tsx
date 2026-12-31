"use client";

import { CalendarClock, CalendarRange } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Segmented } from "@/components/ui/Segmented";
import { useToday } from "@/hooks/useToday";
import { Balance } from "./Balance";
import { Schedule } from "./Schedule";
import { Week } from "./Week";

/** One Schedule section: a single day or the dated week, each with what got done of the plan. */
export function Plan() {
  const [view, setView] = useState<"day" | "week">("day");
  const [date, setDate] = useState("");
  const today = useToday();
  const was = useRef("");
  // At midnight, move on to the new day unless another date is open.
  useEffect(() => {
    if (!today) return;
    const old = was.current;
    was.current = today;
    setDate((d) => (d === old ? today : d));
  }, [today]);
  return (
    <div className="space-y-6">
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: "day", label: <span className="flex items-center gap-1.5"><CalendarClock size={13} /> Day</span> },
          { value: "week", label: <span className="flex items-center gap-1.5"><CalendarRange size={13} /> Week</span> },
        ]}
      />
      {view === "day" ? (
        <div className="grid items-start gap-x-16 gap-y-14 xl:grid-cols-[1.5fr_1fr]">
          <Schedule date={date} setDate={setDate} />
          <Balance date={date} />
        </div>
      ) : (
        <Week
          onOpenDay={(k) => {
            setDate(k);
            setView("day");
          }}
        />
      )}
    </div>
  );
}
