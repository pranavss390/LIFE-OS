"use client";

import { useState } from "react";
import { Segmented } from "@/components/ui/Segmented";
import { FocusHistory } from "./FocusHistory";
import { Pomodoro } from "./Pomodoro";
import { useRoomCall } from "./RoomCall";
import { StudyRooms } from "./StudyTogether";

/** Pomodoro, on your own or in a study room with others. */
export function PomodoroHub() {
  // back from another page while in a room: open straight onto it
  const { room } = useRoomCall();
  const [mode, setMode] = useState<"alone" | "together">(room ? "together" : "alone");
  return (
    <div className="space-y-10">
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: "alone", label: "On your own" },
          { value: "together", label: "In a study room" },
        ]}
      />
      <Pomodoro />
      {mode === "alone" ? <FocusHistory /> : <StudyRooms />}
    </div>
  );
}
