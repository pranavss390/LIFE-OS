"use client";

import { Camera, DoorOpen, ExternalLink, Lock, LogOut, Users, Video } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/Auth";
import { usePro } from "@/components/pro/Pro";
import { Panel } from "@/components/ui/Panel";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { getPomoStatus, onPomoStatus, type PomoStatus } from "@/lib/pomoState";
import { sb } from "@/lib/supabase";
import { PUBLIC_ROOMS } from "@/lib/studyRooms";
import { JitsiFrame } from "./JitsiFrame";
import { cn } from "@/lib/utils";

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
  const [room, setRoom] = useState<{ key: string; label: string; prive?: { token: string; appId: string; room: string } } | null>(null);
  const [priveCode, setPriveCode] = useState("");
  const [priveBusy, setPriveBusy] = useState(false);
  const [counts, setCounts] = useState<Record<string, Member[]>>({});
  const [members, setMembers] = useState<Member[]>([]);
  const [code, setCode] = useState("");
  const [video, setVideo] = useState(false);
  const [error, setError] = useState("");
  const [meet, setMeet] = useState<{ url: string; set_by: string; updated_at: string } | null>(null);
  const [meetIn, setMeetIn] = useState("");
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

  const loadMeet = useCallback(async (key: string) => {
    type L = { url: string; set_by: string; updated_at: string };
    let row: L | null = null;
    if (key.startsWith("priv:")) {
      const { data } = await sb().rpc("get_room_link", { r: key });
      row = ((data ?? []) as L[])[0] ?? null;
    } else {
      const { data } = await sb().from("room_links").select("url,set_by,updated_at").eq("room", key).maybeSingle();
      row = (data as L | null) ?? null;
    }
    // a link older than 8 hours is probably a finished call
    setMeet(row && Date.now() - Date.parse(row.updated_at) < 8 * 3600_000 ? row : null);
  }, []);

  const loadRoom = useCallback(async (key: string) => {
    void loadMeet(key);
    if (key.startsWith("pub:")) setMembers((await loadPublic())[key] ?? []);
    else {
      const { data, error: e } = await sb().rpc("room_members", { r: key });
      if (e?.message.includes("too_many")) return setError("You've tried too many room codes. Wait 15 minutes and try again.");
      setMembers((data ?? []) as Member[]);
    }
  }, [loadPublic, loadMeet]);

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

  const shareMeet = async (key: string) => {
    const isPriv = key.startsWith("priv:");
    let url = meetIn.trim();
    if (isPriv && !/^https?:\/\//i.test(url)) url = "https://" + url;
    if (isPriv) {
      if (!/^https:\/\/[^\s]{4,300}$/.test(url)) return setError("Paste a link that starts with https:// — from Google Meet, Zoom, Discord or any other call app.");
    } else {
      url = url.split("?")[0];
      if (!/^https:\/\/meet\.google\.com\/[a-z0-9_-]{3,60}$/.test(url)) return setError("That doesn't look like a Google Meet link (meet.google.com/abc-defg-hij).");
    }
    const { error: e } = isPriv
      ? await sb().rpc("set_room_link", { r: key, u: url, n: name.trim().slice(0, 30) })
      : await sb().from("room_links").upsert({ room: key, url, set_by: name.trim().slice(0, 30) }, { onConflict: "room" });
    if (e) return setError("Couldn't share the link. Check your connection.");
    setError("");
    setMeetIn("");
    void loadMeet(key);
  };
  const clearMeet = async (key: string) => {
    if (key.startsWith("priv:")) await sb().rpc("clear_room_link", { r: key });
    else await sb().from("room_links").delete().eq("room", key);
    setMeet(null);
  };

  const join = (key: string, label: string) => {
    setMeet(null);
    if (!name.trim()) return setError("Add a name first — it's what others in the room will see.");
    setError("");
    setVideo(false);
    setRoom({ key, label });
  };
  const joinPrive = async () => {
    if (!name.trim()) return setError("Add a name first — it's what others in the room will see.");
    if (!priveCode.trim()) return;
    setPriveBusy(true);
    setError("");
    try {
      const { data, error: e } = await sb().functions.invoke("jaas-token", { body: { code: priveCode.trim(), name: name.trim() } });
      if (e) {
        let why = "";
        try {
          why = ((await (e as { context?: Response }).context?.json()) as { error?: string })?.error ?? "";
        } catch {}
        setError(why === "wrong_code" ? "That code isn't right." : why === "too_many" ? "Too many wrong tries. Wait 15 minutes and try again." : "Couldn't open Privè. Check your connection and try again.");
        return;
      }
      const key = await roomKey("prive:" + priveCode.trim());
      setVideo(true);
      setRoom({ key, label: "Privè", prive: data as { token: string; appId: string; room: string } });
      setPriveCode("");
    } finally {
      setPriveBusy(false);
    }
  };

  const joinPrivate = async () => {
    if (code.trim().length < 8) return setError("Pick a room code of at least 8 characters and share it with the people you study with. Longer codes are harder to guess.");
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
    const isPriv = room.key.startsWith("priv:") && !room.prive;
    const v = room.prive ? ({ kind: "jitsi", appId: room.prive.appId, room: room.prive.room, jwt: room.prive.token } as const) : isPriv ? ({ kind: "meet", label: "your call" } as const) : PUBLIC_ROOMS.find((r) => "pub:" + r.id === room.key)?.video;
    const host = (u: string) => u.replace(/^https?:\/\//, "").split("/")[0];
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
            <li key={i} className="flex items-center justify-between rounded-lg border border-parchment/[0.08] bg-obsidian-950/30 px-3 py-2 text-sm">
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

        {v?.kind === "jitsi" ? (
          video ? (
            <div>
              <JitsiFrame appId={v.appId} room={v.room} jwt={v.jwt} name={name.trim() || "Student"} height={480} onClose={() => setVideo(false)} />
              <button className="btn-ghost mt-2 text-xs" onClick={() => setVideo(false)}>
                Close video
              </button>
            </div>
          ) : (
            <button className="btn-gold" onClick={() => setVideo(true)}>
              <Video size={15} /> Join the video room
            </button>
          )
        ) : v?.kind === "meet" ? (
          meet ? (
            <div className="flex flex-wrap items-center gap-2">
              <a className="btn-gold inline-flex" href={meet.url} target="_blank" rel="noopener noreferrer">
                <Video size={15} /> {isPriv ? `Join the call (${host(meet.url)})` : "Join the Meet"} <ExternalLink size={13} />
              </a>
              <span className="text-[11px] text-parchment-muted">Started by {meet.set_by}</span>
              <button className="btn-ghost text-xs" onClick={() => void clearMeet(room.key)}>
                Call ended
              </button>
            </div>
          ) : (
            <div>
              <a className="btn-gold inline-flex" href="https://meet.new" target="_blank" rel="noopener noreferrer">
                <Video size={15} /> Start a Google Meet <ExternalLink size={13} />
              </a>
              <p className="mb-2 mt-3 text-[11px] text-parchment-muted">
                {isPriv ? "Start a call on Google Meet, or any service you like (Zoom, Discord, WhatsApp…), then paste its link here so the others in this room can join." : "Sign in to Google in the new tab, start the meeting, then paste its link here so the others can join."}
              </p>
              <div className="flex gap-2">
                <input className="input" aria-label="Meet link" placeholder={isPriv ? "Paste a call link (https://…)" : "meet.google.com/abc-defg-hij"} value={meetIn} onChange={(e) => setMeetIn(isPriv ? e.target.value : e.target.value.replace(/^(?!https?:)(meet\.google\.com)/, "https://$1"))} />
                <button className="btn-ghost shrink-0" onClick={() => void shareMeet(room.key)}>
                  Share with the room
                </button>
              </div>
            </div>
          )
        ) : !v ? (
          <p className="text-sm text-parchment-muted"></p>
        ) : !v.url ? (
          <p className="text-sm text-parchment-muted">The {v.label} video room for this room isn&apos;t switched on yet.</p>
        ) : v.kind === "embed" ? (
          video ? (
            <div>
              <div className="overflow-hidden rounded-xl border border-parchment/10">
                <iframe title="Study room video" src={v.url} allow="camera; microphone; display-capture; fullscreen; autoplay" className="h-[420px] w-full bg-black" />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                <button className="btn-ghost" onClick={() => setVideo(false)}>
                  Close video
                </button>
                <a className="inline-flex items-center gap-1 text-gold hover:underline" href={v.url} target="_blank" rel="noopener noreferrer">
                  Open in a new tab <ExternalLink size={12} />
                </a>
              </div>
            </div>
          ) : (
            <button className="btn-gold" onClick={() => setVideo(true)}>
              <Video size={15} /> Join the video room
            </button>
          )
        ) : (
          <a className="btn-gold inline-flex" href={v.url} target="_blank" rel="noopener noreferrer">
            <Video size={15} /> Join on {v.label} <ExternalLink size={13} />
          </a>
        )}
        <p className="mt-4 text-[11px] leading-relaxed text-parchment-muted">
          {v?.kind === "jitsi" ? "Your camera and microphone start off. " : v?.kind === "meet" && isPriv ? "The call opens in a new tab on whichever service the link is from. " : v?.kind === "link" || v?.kind === "meet" ? `Video opens on ${v.label} and asks you to sign in there. ` : "Your camera and microphone start off. "}Others in the room see your name and whether you&apos;re focusing — nothing else. Use only a first name.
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
            <li key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-parchment/[0.08] bg-obsidian-950/30 px-3 py-2.5">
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
      <p className="eyebrow mb-2">Privè · members with the code</p>
      <div className="mb-5 flex gap-2">
        <input className="input" type="password" inputMode="numeric" autoComplete="off" aria-label="Privè code" placeholder="Room code" value={priveCode} onChange={(e) => setPriveCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void joinPrive()} />
        <button className="btn-gold shrink-0" disabled={priveBusy || !priveCode.trim()} onClick={() => void joinPrive()}>
          <Lock size={14} /> Enter
        </button>
      </div>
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
