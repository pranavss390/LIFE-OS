"use client";

import { ExternalLink, Maximize2, PictureInPicture2, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/components/auth/Auth";
import { getPomoStatus, onPomoStatus } from "@/lib/pomoState";
import { PUBLIC_ROOMS, type Video } from "@/lib/studyRooms";
import { sb } from "@/lib/supabase";
import { JitsiFrame } from "./JitsiFrame";

/**
 * The study room you're in and its video call live here, above the chapters, so
 * the call keeps going when you open another page of Sepra OS. On the Pomodoro
 * page the call sits in the room panel; anywhere else it shrinks to a mini player
 * in the corner, and it can pop out into its own always-on-top window.
 */

export const ROOM_HASH = "#studies-focus";
const BEAT = 20_000;

export interface Room {
  key: string;
  label: string;
  /** the name you joined under, shown to the others */
  me: string;
  prive?: { token: string; appId: string; room: string };
}

/** How a room does video: in the page (jitsi, embed) or out on another site (meet, link). */
export function roomVideo(room: Room): Video | undefined {
  if (room.prive) return { kind: "jitsi", appId: room.prive.appId, room: room.prive.room, jwt: room.prive.token };
  if (room.key.startsWith("priv:")) return { kind: "meet", label: "your call" };
  return PUBLIC_ROOMS.find((r) => "pub:" + r.id === room.key)?.video;
}

interface CallState {
  room: Room | null;
  setRoom: (r: Room | null) => void;
  /** whether the in-page video call is open */
  video: boolean;
  setVideo: (v: boolean) => void;
  /** set when checking in to the room fails */
  beatError: string;
  /** the spot in the room panel the call fills when you're on that page */
  setSlot: (el: HTMLElement | null) => void;
}

const Ctx = createContext<CallState | null>(null);

export function useRoomCall() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useRoomCall outside RoomCallProvider");
  return c;
}

export function RoomCallProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const uid = session?.user.id ?? "";
  const [room, setRoomState] = useState<Room | null>(null);
  const [video, setVideo] = useState(false);
  const [beatError, setBeatError] = useState("");
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  const setRoom = useCallback((r: Room | null) => {
    setRoomState(r);
    setVideo(!!r?.prive);
  }, []);

  // signed out: leave the room
  useEffect(() => {
    if (!uid) setRoom(null);
  }, [uid, setRoom]);

  // check in every 20s while you're in a room, wherever you are in the app
  useEffect(() => {
    if (!room || !uid) return;
    const beat = async () => {
      const { error } = await sb()
        .from("study_presence")
        .upsert({ user_id: uid, room: room.key, name: room.me.slice(0, 30), status: getPomoStatus() }, { onConflict: "user_id" });
      setBeatError(error ? "Couldn't check in to the room. Check your connection." : "");
    };
    void beat();
    const t = setInterval(() => void beat(), BEAT);
    const off = onPomoStatus(() => void beat());
    // (the query only runs once awaited, hence the .then)
    const bye = () => void sb().from("study_presence").delete().eq("user_id", uid).then(() => {});
    window.addEventListener("pagehide", bye);
    return () => {
      clearInterval(t);
      off();
      window.removeEventListener("pagehide", bye);
      bye();
    };
  }, [room, uid]);

  return (
    <Ctx.Provider value={{ room, setRoom, video, setVideo, beatError, setSlot }}>
      {children}
      <CallDock slot={slot} />
    </Ctx.Provider>
  );
}

/** Marks where the call shows inside the room panel. */
export function CallSlot({ height = 480 }: { height?: number }) {
  const { setSlot } = useRoomCall();
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    setSlot(ref.current);
    return () => setSlot(null);
  }, [setSlot]);
  return <div ref={ref} style={{ height }} className="w-full" aria-hidden />;
}

type DocPiP = { requestWindow: (o?: { width?: number; height?: number }) => Promise<Window> };
const docPiP = () => (typeof window !== "undefined" ? (window as unknown as { documentPictureInPicture?: DocPiP }).documentPictureInPicture : undefined);

/** Copy the page's styles and theme into the pop-out window so it looks the same. */
function dressPopout(w: Window) {
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const css = Array.from(sheet.cssRules, (r) => r.cssText).join("\n");
      const s = w.document.createElement("style");
      s.textContent = css;
      w.document.head.appendChild(s);
    } catch {
      if (!sheet.href) continue;
      const l = w.document.createElement("link");
      l.rel = "stylesheet";
      l.href = sheet.href;
      w.document.head.appendChild(l);
    }
  }
  const root = document.documentElement;
  w.document.documentElement.className = root.className;
  for (const a of Array.from(root.attributes)) if (a.name.startsWith("data-") || a.name === "style") w.document.documentElement.setAttribute(a.name, a.value);
  w.document.body.className = "bg-obsidian text-parchment";
  w.document.body.style.margin = "0";
  w.document.title = "Study room · Sepra OS";
}

function CallDock({ slot }: { slot: HTMLElement | null }) {
  const { room, video, setVideo } = useRoomCall();
  const box = useRef<HTMLDivElement>(null);
  const [popout, setPopout] = useState<Window | null>(null);
  // only known in the browser, so read it after the first render
  const [canPop, setCanPop] = useState(false);
  useEffect(() => setCanPop(!!docPiP()), []);
  const v = room ? roomVideo(room) : undefined;
  const live = !!room && video && (v?.kind === "jitsi" || (v?.kind === "embed" && !!v.url));
  const docked = !!slot && !popout;

  // keep the docked call laid exactly over its spot in the room panel as the page scrolls
  useLayoutEffect(() => {
    if (!live || !docked || !slot) return;
    let raf = 0;
    const follow = () => {
      const el = box.current;
      if (el) {
        const r = slot.getBoundingClientRect();
        el.style.transform = `translate(${Math.round(r.left)}px, ${Math.round(r.top)}px)`;
        el.style.width = `${r.width}px`;
        el.style.height = `${r.height}px`;
      }
      raf = requestAnimationFrame(follow);
    };
    follow();
    return () => {
      cancelAnimationFrame(raf);
      const el = box.current;
      if (el) for (const p of ["transform", "width", "height"]) el.style.removeProperty(p);
    };
  }, [live, docked, slot]);

  // the call ended: close the pop-out window too
  useEffect(() => {
    if (!live && popout) {
      popout.close();
      setPopout(null);
    }
  }, [live, popout]);

  if (!live || !room || !v) return null;

  const openPopout = async () => {
    const api = docPiP();
    if (!api) return;
    try {
      const w = await api.requestWindow({ width: 420, height: 300 });
      dressPopout(w);
      w.addEventListener("pagehide", () => setPopout(null));
      setPopout(w);
    } catch {
      /* the browser said no; stay in the page */
    }
  };

  const call =
    v.kind === "jitsi" ? (
      <JitsiFrame appId={v.appId} room={v.room} jwt={v.jwt} name={room.me || "Student"} height="100%" onClose={() => setVideo(false)} />
    ) : v.kind === "embed" ? (
      <iframe title="Study room video" src={v.url} allow="camera; microphone; display-capture; fullscreen; autoplay; picture-in-picture" className="h-full w-full rounded-xl border border-parchment/10 bg-black" />
    ) : null;

  const back = () => {
    if (popout) popout.close();
    setPopout(null);
    window.location.hash = ROOM_HASH;
  };

  const bar = (
    <div className="flex items-center gap-1 border-b border-parchment/20 bg-obsidian px-2 py-1.5 text-parchment">
      <span className="mr-auto truncate pl-1 font-sans text-[13px] font-semibold">
        <span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-oxblood-500 align-middle" />
        {room.label}
      </span>
      {!popout && canPop && (
        <button className="p-1.5 text-parchment-dim hover:text-gold" onClick={() => void openPopout()} title="Pop out into its own window (the call reconnects)" aria-label="Pop out">
          <PictureInPicture2 size={14} />
        </button>
      )}
      <button className="p-1.5 text-parchment-dim hover:text-gold" onClick={back} title="Back to the room" aria-label="Back to the room">
        {popout ? <ExternalLink size={14} /> : <Maximize2 size={14} />}
      </button>
      <button className="p-1.5 text-parchment-dim hover:text-oxblood-500" onClick={() => setVideo(false)} title="End video" aria-label="End video">
        <X size={14} />
      </button>
    </div>
  );

  // popped out: the call lives in its own small window (moving it there reconnects it)
  if (popout)
    return createPortal(
      <div className="flex h-screen flex-col">
        {bar}
        <div className="min-h-0 flex-1">{call}</div>
      </div>,
      popout.document.body,
    );

  // Same element in both layouts, so switching pages never reloads the call.
  return (
    <div
      ref={box}
      role="region"
      aria-label="Study room video"
      className={
        docked
          ? "fixed left-0 top-0 z-30 flex flex-col"
          : "above-bar fixed left-5 z-[60] flex h-[204px] w-[min(320px,calc(100vw-2.5rem))] flex-col overflow-hidden border-[1.5px] border-parchment bg-obsidian shadow-pop"
      }
    >
      {!docked && bar}
      <div className="min-h-0 flex-1">
        {call}
      </div>
    </div>
  );
}
