"use client";

import { useMemo, useState } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { ShortcutsDialog } from "@/components/notes/ShortcutsUI";
import { resolveBindings, type Bindings } from "@/components/notes/shortcuts";
import { MEDITATION_DEFAULTS, type Guide, type MeditationPrefs } from "@/components/mind/Meditation";
import { Choice, Field, Row, SettingsPage, Toggle } from "./SettingsKit";

/** Health › Settings */
export function HealthSettings() {
  const [target, setTarget] = useLocalStorage<number>("hydration-target", 8);
  const [glass, setGlass] = useLocalStorage<number>("hydration-glass", 250);
  return (
    <SettingsPage chapter="health">
      <Row id="hydration" title="Hydration" about={`Your daily goal: ${((target * glass) / 1000).toFixed(2).replace(/\.?0+$/, "")} litres.`}>
        <div className="grid max-w-md grid-cols-2 gap-3">
          <Field label="Glasses a day">
            <input type="number" min={1} max={20} className="input text-center tabular-nums" value={target} onChange={(e) => setTarget(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} />
          </Field>
          <Field label="One glass (ml)">
            <input type="number" min={50} max={1000} step={50} className="input text-center tabular-nums" value={glass} onChange={(e) => setGlass(Math.max(50, Math.min(1000, Number(e.target.value) || 250)))} />
          </Field>
        </div>
      </Row>
    </SettingsPage>
  );
}

/** Mind › Settings */
export function MindSettings() {
  const [prefs, setPrefs] = useLocalStorage<MeditationPrefs>("meditation-prefs", MEDITATION_DEFAULTS);
  const [birth, setBirth] = useLocalStorage<string>("memento-birth", "2000-01-01");
  const [years, setYears] = useLocalStorage<number>("memento-years", 80);
  return (
    <SettingsPage chapter="mind">
      <Row id="meditation" title="Meditation" about="Where each sitting starts. You can still change it before you begin.">
        <div className="space-y-4">
          <Field label="Length">
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Choice<number>
                label="Length in minutes"
                value={prefs.minutes}
                onChange={(m) => setPrefs({ ...prefs, minutes: m })}
                options={[3, 5, 10, 20, 30].map((m) => ({ value: m, label: `${m} min` }))}
              />
              <input
                type="number"
                min={1}
                max={180}
                aria-label="Other length in minutes"
                className="input w-20 text-center tabular-nums"
                value={prefs.minutes}
                onChange={(e) => setPrefs({ ...prefs, minutes: Math.max(1, Math.min(180, Number(e.target.value) || 1)) })}
              />
            </div>
          </Field>
          <div>
            <p className="mb-1 font-sans text-[13px] font-semibold">Breathing guide</p>
            <Choice<Guide>
              label="Breathing guide"
              value={prefs.guide}
              onChange={(g) => setPrefs({ ...prefs, guide: g })}
              options={[
                { value: "box", label: "Box" },
                { value: "478", label: "4·7·8" },
                { value: "silent", label: "Silent" },
              ]}
            />
          </div>
        </div>
      </Row>
      <Row id="memento" title="Memento Mori" about="Your life in weeks is drawn from these.">
        <div className="grid max-w-md gap-4">
          <Field label="Date of birth">
            <input type="date" className="input" value={birth} onChange={(e) => setBirth(e.target.value)} />
          </Field>
          <Field label={`Years to plan for · ${years}`}>
            <input type="range" min={50} max={100} value={years} onChange={(e) => setYears(Number(e.target.value))} className="mt-2 w-full accent-gold" />
          </Field>
        </div>
      </Row>
    </SettingsPage>
  );
}

/** Notes › Settings */
export function NotesSettings() {
  const [sidebar, setSidebar] = useLocalStorage<boolean>("notes-sidebar", true);
  const [keysOpen, setKeysOpen] = useLocalStorage<boolean>("notes-shortcuts-open", true);
  const [custom, setCustom] = useLocalStorage<Bindings>("notes-shortcuts", {});
  const bindings = useMemo(() => resolveBindings(custom), [custom]);
  const [dialog, setDialog] = useState(false);
  return (
    <SettingsPage chapter="notes">
      <Row id="notes-layout" title="Layout" about="How the notebook opens.">
        <div className="space-y-2">
          <Toggle on={sidebar} onChange={setSidebar} label="Show the courses and pages sidebar" />
          <Toggle on={keysOpen} onChange={setKeysOpen} label="Show the shortcuts card" />
        </div>
      </Row>
      <Row id="notes-shortcuts" title="Keyboard shortcuts" about="Change the keys for the notebook's commands.">
        <button className="btn-ghost" onClick={() => setDialog(true)}>
          Customise shortcuts
        </button>
      </Row>
      <ShortcutsDialog open={dialog} onClose={() => setDialog(false)} custom={custom} setCustom={setCustom} bindings={bindings} />
      <p className="mt-6">
        <a href="#notes" className="font-sans text-[13px] font-semibold underline underline-offset-4">
          Back to the notebook
        </a>
      </p>
    </SettingsPage>
  );
}
