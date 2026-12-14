"use client";

import { Timer, Users } from "lucide-react";
import { useState } from "react";
import { Segmented } from "@/components/ui/Segmented";
import { FocusHistory } from "./FocusHistory";
import { Pomodoro } from "./Pomodoro";
import { StudyRooms } from "./StudyTogether";

/** Pomodoro, on your own or in a study room with others. */
export function PomodoroHub() {
  const [mode, setMode] = useState<"alone" | "together">("alone");
  return (
    <div className="space-y-6">
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: "alone", label: <span className="flex items-center gap-1.5"><Timer size={13} /> Alone</span> },
          { value: "together", label: <span className="flex items-center gap-1.5"><Users size={13} /> Together</span> },
        ]}
      />
      {mode === "alone" ? (
        <div className="grid items-start gap-6 xl:grid-cols-[1fr_1.3fr]">
          <Pomodoro />
          <FocusHistory />
        </div>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[1fr_1.3fr]">
          <Pomodoro />
          <StudyRooms />
        </div>
      )}
    </div>
  );
}
