"use client";

import { BellRing } from "lucide-react";
import { useEffect, useState } from "react";
import { ProGate, usePro } from "@/components/pro/Pro";
import { PriorityTasks, type Task } from "./PriorityTasks";
import { Reminders } from "./Reminders";

const REMINDERS = { id: "reminders", label: "Reminders", icon: BellRing, blurb: "Alerts, emails and webhooks, as early as you like.", Component: () => <Reminders /> };

const showReminders = () => document.getElementById("reminders")?.scrollIntoView({ behavior: "smooth", block: "start" });
/** Side by side from 1280px; below that the reminders sit under the list */
const stacked = () => !window.matchMedia("(min-width: 1280px)").matches;

/** What to do, with the reminders for it alongside. */
export function PrioritiesPage() {
  const { isPro } = usePro();
  const [remindFor, setRemindFor] = useState<Task | null>(null);

  // Alerts and reminder emails link to #command-reminders
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const read = () => {
      if (window.location.hash === "#command-reminders" && stacked()) t = setTimeout(showReminders, 900);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => {
      clearTimeout(t);
      window.removeEventListener("hashchange", read);
    };
  }, []);

  return (
    <div className="grid items-start gap-x-16 gap-y-14 xl:grid-cols-[1.3fr_1fr]">
      <PriorityTasks
        onRemind={
          isPro
            ? (t) => {
                setRemindFor({ ...t });
                if (stacked()) showReminders();
              }
            : undefined
        }
      />
      <div id="reminders" className="min-w-0 scroll-mt-[calc(var(--nav-h)+64px)]">
        <ProGate mod={REMINDERS}>
          <Reminders task={remindFor} />
        </ProGate>
      </div>
    </div>
  );
}
