"use client";

import { Sprout } from "lucide-react";
import { ProGate, usePro } from "@/components/pro/Pro";
import { Habits, Hydration } from "./Habits";

const DISCIPLINES = { id: "disciplines", label: "Disciplines", icon: Sprout, blurb: "Small daily rules, kept without negotiation.", Component: () => <Habits /> };

/** The two things to tick off every day: disciplines and water. */
export function Daily() {
  const { isPro, status } = usePro();
  return (
    <div className="grid items-start gap-x-16 gap-y-14 xl:grid-cols-[1.5fr_1fr]">
      {/* without a pass, stacked screens lead with the part that is open */}
      <div className={isPro || status === "checking" ? "min-w-0" : "order-last min-w-0 xl:order-none"}>
        <ProGate mod={DISCIPLINES}>
          <Habits />
        </ProGate>
      </div>
      <Hydration />
    </div>
  );
}
