"use client";

import { useNow } from "@/hooks/useNow";
import { PressPicture } from "./front/PressPicture";

export function LostPicture() {
  const now = useNow(60_000);
  return <div className="relative h-[62vw] max-h-[460px]">{now && <PressPicture scene="note" now={now} className="absolute inset-0 h-full w-full" />}</div>;
}
