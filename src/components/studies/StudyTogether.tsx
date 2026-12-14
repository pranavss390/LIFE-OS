"use client";

import { Camera, DoorOpen, ExternalLink, Lock, LogOut, Users, Video } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/Auth";
import { usePro } from "@/components/pro/Pro";
import { Panel } from "@/components/ui/Panel";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { getPomoStatus, onPomoStatus, type PomoStatus } from "@/lib/pomoState";
import { sb } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const PUBLIC_ROOMS = [
  { id: "library", name: "The Library", blurb: "Quiet, steady focus." },
  { id: "exams", name: "Exam Season", blurb: "Revising for finals together." },
  { id: "night", name: "Night Owls", blurb: "Late sessions, good company." },
];
const FRESH = 75_000; // someone is "in" if they checked in within this long
const BEAT = 20_000;

interface Member {
  name: string;
  status: PomoStatus;
  since: string;
}
const STATUS_LABEL: Record<PomoStatus, string> = { focus: "Focusing", break: "On a break", idle: "Here" };

async function roomKey(code: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("sepra-room:" + code.trim().toLowerCase()));
  return "priv:" + Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 24);
}
/** The video room's name on Jitsi: stable per study room, not a plain word. */
const videoName = (room: string) => "SepraOS" + room.replace(/[^a-z0-9]/gi, "").slice(0, 28) + "q7x";

function ago(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 1 ? "just joined" : m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

/** Study together: join a room, see who's studying, and open a camera room if you like. Pro members only. */
export function StudyRooms() {
  const { cloud, session } = useAuth();
  const { isPro, openDialog } = usePro();
  const uid = session?.user.id ?? "";
  const [name, setName] = useLocalStorage<string>("study-name", "");
  const [room, setRoom] = useState<{ key: string; label: string } | null>(null);
  const [counts, setCounts] = useState<Record<string, Member[]>>({});
  const [members, setMembers] = useState<Member[]>([]);
  const [code, setCode] = useState("");
  const [video, setVideo] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<PomoStatus>(getPomoStatus());
  const statusRef = useRef(status);
  statusRef.current = status;

  useEffect(() => onPomoStatus(setStatus), []);

  const cutoff = () => new Date(Date.now() - FRESH).toISOString();

  /** Who is in the public rooms */
  const loadPublic = useCallback(async () => {
    const { data } = await sb().from("study_presence").select("room,name,status,since").like("room", "pub:%").gt("updated_at", cutoff());
    const by: Record<string, Member[]> = {};
    for (const r of (data ?? []) as (Member & { room: string })[]) (by[r.room] ??= []).push(r);
    setCounts(by);
    return by;
  }, []);

  const loadRoom = useCallback(async (key: string) => {
    if (key.startsWith("pub:")) setMembers((await loadPublic())[key] ?? []);
    else {
      const { data } = await sb().rpc("room_members", { r: key });
      setMembers((data ?? []) as Member[]);
    }
  }, [loadPublic]);

  const beat = useCallback(async (key: string) => {
    const { error } = await sb()
      .from("study_presence")
      .upsert({ user_id: uid, room: key, name: name.trim().slice(0, 30), status: statusRef.current }, { onConflict: "user_id" });
    if (error) setError("Couldn't check in to the room. Check your connection.");
    else setError("");
  }, [uid, name]);

  // browsing rooms: refresh who's where
  useEffect(() => {
    if (!cloud || !session || !isPro || room) return;
    void loadPublic();
    const t = setInterval(() => void loadPublic(), 15_000);
    return () => clearInterval(t);
  }, [cloud, session, isPro, room, loadPublic]);

  // in a room: check in every 20s and refresh the member list
  useEffect(() => {
    if (!room || !uid) return;
    void beat(room.key).then(() => loadRoom(room.key));
    const t = setInterval(() => void beat(room.key), BEAT);
    const t2 = setInterval(() => void loadRoom(room.key), 12_000);
    // (the query only runs once awaited, hence the .then)
    const bye = () => void sb().from("study_presence").delete().eq("user_id", uid).then(() => {});
    window.addEventListener("pagehide", bye);
    return () => {
      clearInterval(t);
      clearInterval(t2);
      window.removeEventListener("pagehide", bye);
      bye();
    };
  }, [room, uid, beat, loadRoom]);

  // a change of timer status shows up straight away
  useEffect(() => {
    if (room) void beat(room.key).then(() => loadRoom(room.key));
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  const join = (key: string, label: string) => {
    if (!name.trim()) return setError("Add a name first — it's what others in the room will see.");
    setError("");
    setVideo(false);
    setRoom({ key, label });
  };
  const joinPrivate = async () => {
    if (code.trim().length < 4) return setError("Pick a room code of at least 4 characters and share it with the people you study with.");
    join(await roomKey(code), "Private room");
  };

  if (!cloud) {
    return (
      <Panel title="Study together" eyebrow="Rooms" icon={Users} tone="green">
        <p className="text-sm text-parchment-dim">Study rooms need the online version of Sepra OS (sepra.in), where you can sign in.</p>
      </Panel>
    );
  }
  if (!session) {
    return (
      <Panel title="Study together" eyebrow="Rooms" icon={Users} tone="green">
        <p className="text-sm text-parchment-dim">Sign in (top right) to join a study room.</p>
      </Panel>
    );
  }
  if (!isPro) {
    return (
      <Panel title="Study together" eyebrow="Rooms · Pro" icon={Users} tone="green">
        <p className="mb-3 text-sm text-parchment-dim">Study rooms are for Pro members: see who else is studying and join them on video.</p>
        <button className="btn-gold" onClick={() => openDialog()}>
          <Lock size={14} /> Unlock Pro
        </button>
      </Panel>
    );
  }

  if (room) {
    const jitsi = `https://meet.jit.si/${videoName(room.key)}`;
    const hash = `#config.prejoinPageEnabled=false&config.startWithVideoMuted=true&config.startWithAudioMuted=true&userInfo.displayName=${encodeURIComponent(JSON.stringify(name.trim()))}`;
    const me = members.some((m) => m.name === name.trim());
    return (
      <Panel
        title={room.label}
        eyebrow={`${Math.max(members.length, me ? 1 : 1)} studying now`}
        icon={Users}
        tone="green"
        action={
          <button className="btn-ghost" onClick={() => setRoom(null)}>
            <LogOut size={14} /> Leave
          </button>
        }
      >
        <ul className="mb-4 space-y-1.5" aria-label="People in this room">
          {members.length === 0 && <li className="text-sm text-parchment-muted">Just you for now.</li>}
          {members.map((m, i) => (
            <li key={i} className="flex items-center justify-between rounded-lg border border-gold/10 bg-obsidian-950/30 px-3 py-2 text-sm">
              <span className="flex items-center gap-2">
                <span className={cn("h-2 w-2 rounded-full", m.status === "focus" ? "bg-gold" : m.status === "break" ? "bg-racing-500" : "bg-parchment-muted")} />
                {m.name}
                {m.name === name.trim() && <span className="text-[11px] text-parchment-muted">(you)</span>}
              </span>
              <span className="text-[11px] text-parchment-muted">
                {STATUS_LABEL[m.status]} · {ago(m.since)}
              </span>
            </li>
          ))}
        </ul>
        {error && <p className="mb-3 text-sm text-oxblood-500">{error}</p>}

        {video ? (
          <div>
            <div className="overflow-hidden rounded-xl border border-gold/15">
              <iframe title="Study room video" src={jitsi + hash} allow="camera; microphone; display-capture; fullscreen; autoplay" className="h-[420px] w-full bg-black" />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
              <button className="btn-ghost" onClick={() => setVideo(false)}>
                Close video
              </button>
              <a className="inline-flex items-center gap-1 text-gold hover:underline" href={jitsi + hash} target="_blank" rel="noopener noreferrer">
                Open in a new tab <ExternalLink size={12} />
              </a>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button className="btn-gold" onClick={() => setVideo(true)}>
              <Video size={15} /> Join the video room
            </button>
            <a className="btn-ghost" href={jitsi + hash} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={14} /> New tab
            </a>
          </div>
        )}
        <p className="mt-4 text-[11px] leading-relaxed text-parchment-muted">
          Video runs on Jitsi (free, no account). Your camera and microphone start off. Others in the room see your name and whether you&apos;re focusing — nothing else. Use only a first name.
        </p>
      </Panel>
    );
  }

  return (
    <Panel title="Study together" eyebrow="Pro · Rooms" icon={Users} tone="green">
      <label className="mb-4 block">
        <span className="eyebrow">Your name in the room</span>
        <input className="input mt-1" aria-label="Your name in the room" placeholder="First name" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      {error && <p className="mb-3 text-sm text-oxblood-500">{error}</p>}
      <p className="eyebrow mb-2">Open rooms</p>
      <ul className="mb-5 space-y-2">
        {PUBLIC_ROOMS.map((r) => {
          const key = "pub:" + r.id;
          const here = counts[key] ?? [];
          return (
            <li key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-gold/10 bg-obsidian-950/30 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm">{r.name}</p>
                <p className="truncate text-[11px] text-parchment-muted">
                  {here.length ? `${here.length} studying: ${here.slice(0, 4).map((m) => m.name).join(", ")}${here.length > 4 ? "…" : ""}` : r.blurb}
                </p>
              </div>
              <button className="btn-ghost shrink-0" onClick={() => join(key, r.name)} aria-label={`Join ${r.name}`}>
                <DoorOpen size={14} /> Join
              </button>
            </li>
          );
        })}
      </ul>
      <p className="eyebrow mb-2">Private room</p>
      <div className="flex gap-2">
        <input className="input" aria-label="Private room code" placeholder="A code you share with friends" value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn-gold shrink-0" onClick={joinPrivate}>
          <Camera size={14} /> Join
        </button>
      </div>
      <p className="mt-2 text-[11px] text-parchment-muted">Anyone with the same code lands in the same room. It isn&apos;t listed anywhere.</p>
    </Panel>
  );
}
