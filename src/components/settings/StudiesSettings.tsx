"use client";

import { Check, ClipboardCopy, ExternalLink, Unplug } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useNow } from "@/hooks/useNow";
import { useSync } from "@/components/sync/Sync";
import { usePro } from "@/components/pro/Pro";
import { useAuth } from "@/components/auth/Auth";
import { ATTENDANCE_DEFAULT, type AttendanceCfg } from "@/lib/classes";
import { bookmarklet, type DcData } from "@/lib/digicampus";
import { POMO_DEFAULTS } from "@/components/studies/Pomodoro";
import { cn } from "@/lib/utils";
import { Field, Row, SettingsPage } from "./SettingsKit";
import { TermSettings } from "./TermSettings";

/** Studies › Settings: the term, attendance, DigiCampus and the Pomodoro. */
export function StudiesSettings() {
  return (
    <SettingsPage chapter="studies">
      <TermSettings />
      <AttendanceRow />
      <DigiCampusRow />
      <Row id="device-sync" title="On your other devices" about="Your timetable, attendance, settings and linked AI keys can follow you to your phone.">
        <DeviceSync />
      </Row>
      <PomodoroRow />
    </SettingsPage>
  );
}

function AttendanceRow() {
  const [cfg, setCfg] = useLocalStorage<AttendanceCfg>("attendance", ATTENDANCE_DEFAULT);
  return (
    <Row id="attendance-target" title="Attendance" about="Every course is measured against this: what you can miss, and how many classes in a row bring you back.">
      <label className="flex items-center gap-2 font-sans text-[14px] font-semibold">
        <input
          type="number"
          min={0}
          max={100}
          className="input w-20 text-center tabular-nums"
          aria-label="Required attendance percentage"
          value={cfg.target}
          onChange={(e) => setCfg((c) => ({ ...c, target: Math.min(100, Math.max(0, Number(e.target.value) || 0)) }))}
        />
        % of classes held
      </label>
      <label className="mt-4 flex items-center gap-2 font-sans text-[14px] font-semibold">
        One class is
        <input
          type="number"
          min={0.25}
          max={6}
          step={0.25}
          className="input w-20 text-center tabular-nums"
          aria-label="Length of one class in hours"
          value={cfg.classHours ?? 1}
          onChange={(e) => setCfg((c) => ({ ...c, classHours: Math.min(6, Math.max(0.25, Number(e.target.value) || 1)) }))}
        />
        {(cfg.classHours ?? 1) === 1 ? "hour" : "hours"}
      </label>
      <p className="mt-1 text-[12.5px] text-parchment-muted">Total hours in each course count every class as this long.</p>
    </Row>
  );
}

function DigiCampusRow() {
  const [cfg, setCfg] = useLocalStorage<AttendanceCfg>("attendance", ATTENDANCE_DEFAULT);
  const [dc, setDc] = useLocalStorage<DcData | null>("digicampus", null);
  const now = useNow(60_000);
  const [copied, setCopied] = useState(false);
  const link = useRef<HTMLAnchorElement>(null);
  const [code, setCode] = useState("");
  useEffect(() => {
    const c = bookmarklet(window.location.origin + window.location.pathname);
    setCode(c);
    // React refuses javascript: URLs in JSX, so set it directly.
    link.current?.setAttribute("href", c);
  }, []);
  // Only link to a DigiCampus address, never anything else typed here
  const portal = dc?.portal || (/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.digiicampus\.com\/?$/i.test(cfg.portal ?? "") ? cfg.portal! : "");
  const ago = dc && now ? Math.max(0, Math.round((now.getTime() - Date.parse(dc.at)) / 6e4)) : null;
  const agoText = ago === null ? "" : ago < 60 ? `${ago} min ago` : ago < 1440 ? `${Math.round(ago / 60)} hr ago` : `${Math.round(ago / 1440)} days ago`;

  return (
    <Row
      id="digicampus"
      title="DigiCampus"
      about="Attendance and the term come only from DigiCampus. Sepra never sees your password: the button reads your attendance inside your own DigiCampus tab and brings only the numbers back here."
    >
      <p className="mb-3 font-sans text-[13px]">
        {dc ? (
          <>
            <span className="font-semibold">Synced {agoText}</span>
            {dc.term?.name ? ` · ${dc.term.name}` : ""} · {dc.courses.length} course{dc.courses.length === 1 ? "" : "s"}
            <button className="ml-3 inline-flex items-center gap-1 font-semibold underline-offset-4 hover:underline" onClick={() => setDc(null)}>
              <Unplug size={12} /> Forget sync
            </button>
          </>
        ) : (
          <span className="font-semibold">Not synced yet</span>
        )}
      </p>
      <ol className="space-y-3 font-sans text-[14px]">
        <li className="grid grid-cols-[22px_1fr] gap-2">
          <span className="font-bold">1</span>
          <span>
            Drag this button to your bookmarks bar:{" "}
            <a
              ref={link}
              onClick={(e) => e.preventDefault()}
              className="ml-1 inline-flex items-center gap-1.5 border-[1.5px] border-parchment bg-parchment px-3 py-1 font-semibold text-obsidian"
              title="Drag me to your bookmarks bar"
            >
              Sync to Sepra
            </a>
            <span className="mt-1 block text-[12.5px] text-parchment-muted">
              On a phone or if dragging doesn&apos;t work: bookmark any page, then edit the bookmark, name it &ldquo;Sync to Sepra&rdquo; and paste this as its address.{" "}
              <button
                className="inline-flex items-center gap-1 font-semibold text-parchment underline underline-offset-4"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(code);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  } catch {}
                }}
              >
                {copied ? <Check size={12} /> : <ClipboardCopy size={12} />} {copied ? "Copied" : "Copy the bookmark address"}
              </button>
            </span>
          </span>
        </li>
        <li className="grid grid-cols-[22px_1fr] gap-2">
          <span className="font-bold">2</span>
          <span>
            Open your college&apos;s DigiCampus and sign in as usual.
            {portal ? (
              <a href={portal} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center gap-1 font-semibold underline underline-offset-4">
                Open DigiCampus <ExternalLink size={12} />
              </a>
            ) : null}
          </span>
        </li>
        <li className="grid grid-cols-[22px_1fr] gap-2">
          <span className="font-bold">3</span>
          <span>Tap &ldquo;Sync to Sepra&rdquo;. Sepra opens on the Attendance page with every course&apos;s attendance and the term&apos;s dates. Do it again whenever you want fresh numbers.</span>
        </li>
      </ol>
      {!dc && (
        <Field label="Your DigiCampus address (optional, for the link above)" className="mt-5 max-w-md">
          <input className="input" placeholder="https://yourcollege.digiicampus.com" value={cfg.portal ?? ""} onChange={(e) => setCfg((c) => ({ ...c, portal: e.target.value.trim() || undefined }))} />
        </Field>
      )}
    </Row>
  );
}

/** Whether this device is carrying attendance (and everything else) to the account's other devices. */
export function DeviceSync() {
  const { active, status } = useSync();
  const { isPro, openDialog } = usePro();
  const { cloud, session } = useAuth();
  let text: React.ReactNode;
  if (!cloud) text = "This copy of Sepra has no accounts, so data stays on this device. Use Data Vault (the drive icon) to move a backup.";
  else if (!session) text = "Sign in to sync. Sync one device with DigiCampus and every device signed in to the same Pro account shows the same attendance.";
  else if (!isPro)
    text = (
      <>
        Syncing across devices is part of Pro. With it, one DigiCampus sync shows up on your phone, laptop and every other signed-in device, along with your timetable, notes and linked AI keys.{" "}
        <button className="font-semibold underline underline-offset-4" onClick={() => openDialog()}>
          Unlock Pro
        </button>
      </>
    );
  else
    text = (
      <>
        <span className="font-semibold">On.</span> Attendance, your timetable, settings and linked AI keys sync to every device signed in as {session.user.email}.
        {status.state === "error" || status.state === "offline" ? <span className="block text-gold">{status.message ?? "Sync is having trouble; it will retry."}</span> : null}
      </>
    );
  return <p className={cn("font-sans text-[13.5px] leading-relaxed", active ? "" : "text-parchment-dim")}>{text}</p>;
}

function PomodoroRow() {
  type Mode = keyof typeof POMO_DEFAULTS;
  const [saved, setSaved] = useLocalStorage<Partial<Record<Mode, number>>>("pomodoro-durations", POMO_DEFAULTS);
  const LABEL: Record<Mode, string> = { focus: "Deep work", short: "Short rest", long: "Long rest" };
  return (
    <Row id="pomodoro" title="Pomodoro lengths" about="In minutes, for the Pomodoro timer.">
      <div className="grid max-w-md grid-cols-3 gap-3">
        {(Object.keys(POMO_DEFAULTS) as Mode[]).map((m) => (
          <Field key={m} label={LABEL[m]}>
            <input
              type="number"
              min={1}
              max={120}
              className="input text-center tabular-nums"
              value={saved[m] || POMO_DEFAULTS[m]}
              onChange={(e) => setSaved({ ...POMO_DEFAULTS, ...saved, [m]: Math.max(1, Math.min(120, Number(e.target.value) || 1)) })}
            />
          </Field>
        ))}
      </div>
    </Row>
  );
}
