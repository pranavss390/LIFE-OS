"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useNow } from "@/hooks/useNow";
import { dayKey } from "@/lib/utils";
import { layOut, TERM_SYSTEM_DEFAULT, TERM_SYSTEMS, withAuto, type TermSystem } from "@/lib/termSystem";
import type { Term, TermEvent } from "@/components/command/TermPlanner";
import { Choice, Field, Row } from "./SettingsKit";

const addDays = (ymd: string, n: number) => {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(y, m - 1, d + n);
  return dayKey(t);
};

const listed = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0]);

/** How terms work at the college, and this term's dates. */
export function TermSettings() {
  const now = useNow(60_000);
  const today = now ? dayKey(now) : "";
  const [term, setTerm, { hydrated }] = useLocalStorage<Term | null>("term", null);
  const [, setEvents] = useLocalStorage<TermEvent[]>("term-events", []);
  const [sys, setSys] = useLocalStorage<TermSystem>("term-system", TERM_SYSTEM_DEFAULT);
  const [draft, setDraft] = useState<Term>({ name: "", start: "", end: "" });
  const [saved, setSaved] = useState(false);

  // Fill the form from the stored term once it has loaded (and again after a DigiCampus sync)
  useEffect(() => {
    if (!hydrated) return;
    setDraft(term ?? (today ? { name: "This trimester", start: today, end: addDays(today, 90) } : { name: "", start: "", end: "" }));
  }, [hydrated, term, today]);

  /** A new pattern re-lays the exams and break when the last class is known. */
  const pickPattern = (next: TermSystem) => {
    setSys(next);
    if (term?.classesEnd && term.classesEnd > term.start) {
      const laid = layOut({ name: term.name, start: term.start, classesEnd: term.classesEnd }, next);
      setTerm({ ...laid.term, ...(term.src ? { src: term.src } : {}) });
      setEvents((all) => withAuto(all, laid.events));
    }
  };

  const save = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!draft.start) return;
    const name = draft.name.trim() || sys.unit;
    if (draft.classesEnd && draft.classesEnd > draft.start) {
      const laid = layOut({ name, start: draft.start, classesEnd: draft.classesEnd }, sys);
      setTerm({ ...laid.term, ...(term?.src ? { src: term.src } : {}) });
      setEvents((all) => withAuto(all, laid.events));
    } else {
      if (!draft.end || draft.end <= draft.start) return;
      const { classesEnd: _drop, ...rest } = draft;
      void _drop;
      setTerm({ ...rest, name });
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const ends = draft.classesEnd ? layOut({ name: "", start: draft.start || draft.classesEnd, classesEnd: draft.classesEnd }, sys).term.end : draft.end;

  return (
    <>
      <Row id="term-pattern" title="How terms work at my college" about="Sets what follows the last class: how long exams run, the break after, and whether repeat exams fall in the next term.">
        <Choice<TermSystem["id"]>
          label="Term pattern"
          value={sys.id}
          onChange={(id) => {
            const p = TERM_SYSTEMS[id];
            if (id === "custom" && sys.id === "custom") return;
            pickPattern({ id: p.id, unit: p.unit, examWeeks: p.examWeeks, breakWeeks: p.breakWeeks, breakLabel: p.breakLabel, repeatExams: p.repeatExams });
          }}
          options={Object.values(TERM_SYSTEMS).map((p) => ({ value: p.id, label: p.label }))}
        />
        <p className="mt-2 text-[13px] text-parchment-muted">{TERM_SYSTEMS[sys.id].about}</p>
        {sys.id === "custom" && (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Called">
              <input className="input" value={sys.unit} onChange={(e) => pickPattern({ ...sys, unit: e.target.value || "Term" })} />
            </Field>
            <Field label="Exam weeks">
              <input type="number" min={0} max={8} className="input" value={sys.examWeeks} onChange={(e) => pickPattern({ ...sys, examWeeks: Math.max(0, Math.min(8, Number(e.target.value) || 0)) })} />
            </Field>
            <Field label="Break weeks">
              <input type="number" min={0} max={16} className="input" value={sys.breakWeeks} onChange={(e) => pickPattern({ ...sys, breakWeeks: Math.max(0, Math.min(16, Number(e.target.value) || 0)) })} />
            </Field>
            <label className="flex items-end gap-2 pb-2 font-sans text-[13px]">
              <input type="checkbox" className="accent-gold" checked={sys.repeatExams} onChange={(e) => pickPattern({ ...sys, repeatExams: e.target.checked })} />
              Repeat exams next term
            </label>
          </div>
        )}
      </Row>

      <Row
        id="term-dates"
        title="This term's dates"
        about={`With a last class, the term ends after the exams, and ${listed(["the exams", `the ${sys.breakLabel.toLowerCase()}`, ...(sys.repeatExams ? ["repeat exams"] : [])])} go on the calendar. A DigiCampus sync fills these in for you.`}
      >
        <form onSubmit={save} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name">
              <input className="input" placeholder={`${sys.unit} II`} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </Field>
            <Field label="Classes start">
              <input type="date" className="input" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} />
            </Field>
            <Field label="Last class">
              <input type="date" className="input" value={draft.classesEnd ?? ""} min={draft.start} onChange={(e) => setDraft({ ...draft, classesEnd: e.target.value || undefined })} />
            </Field>
            <Field label="Term ends" hint={draft.classesEnd ? "Set from the last class and the exam weeks." : undefined}>
              <input type="date" className="input" disabled={!!draft.classesEnd} value={ends} min={draft.start} onChange={(e) => setDraft({ ...draft, end: e.target.value })} />
            </Field>
          </div>
          <div className="flex items-center gap-3">
            <button className="btn-gold" disabled={!draft.start || (!draft.classesEnd && (!draft.end || draft.end <= draft.start))}>
              Save term dates
            </button>
            {saved && (
              <span className="flex items-center gap-1 font-sans text-[13px] font-semibold">
                <Check size={13} /> Saved
              </span>
            )}
            <a href="#studies-term" className="ml-auto font-sans text-[13px] font-semibold underline-offset-4 hover:underline">
              See the term
            </a>
          </div>
        </form>
      </Row>
    </>
  );
}
