"use client";

import type { JSONContent } from "@tiptap/react";
import { AiError, geminiGenerate, type GemPart } from "@/lib/ai";

export interface Firac {
  caseName: string;
  citation: string;
  court: string;
  year: string;
  facts: string[];
  issues: string[];
  rules: string[];
  application: string[];
  conclusion: string[];
  ratio: string;
  keyQuotes: string[];
}

const strs = { type: "ARRAY", items: { type: "STRING" } };
const SCHEMA = {
  type: "OBJECT",
  properties: {
    caseName: { type: "STRING" },
    citation: { type: "STRING" },
    court: { type: "STRING" },
    year: { type: "STRING" },
    facts: strs,
    issues: strs,
    rules: strs,
    application: strs,
    conclusion: strs,
    ratio: { type: "STRING" },
    keyQuotes: strs,
  },
  required: ["caseName", "facts", "issues", "rules", "application", "conclusion"],
};

const SYSTEM = `You are a careful law-school study assistant. You turn a court judgment or case note into a FIRAC summary: Facts, Issue, Rule, Application, Conclusion.
Rules:
- Use only what the document says. Never invent a citation, court, year, quote or holding. If something is not in the document, leave that field empty.
- Write plain, precise sentences a student can revise from.
- Facts: the material facts only, in the order they matter.
- Issues: each legal question the court had to decide, phrased as a question.
- Rules: the legal rules or tests the court applied (statute, doctrine, precedent), with the source named where the document gives it.
- Application: how the court applied those rules to these facts, the reasoning step by step.
- Conclusion: the outcome and orders.
- ratio: the ratio decidendi in one or two sentences.
- keyQuotes: at most three short verbatim quotes that matter, copied exactly. Leave empty if unsure.`;

export interface FiracInput {
  /** a PDF file, or pasted text */
  pdf?: File | null;
  text?: string;
  /** "short" = two points a section at most, for the Case Briefs box */
  short?: boolean;
  extra?: string;
  /** quicker, lighter model (default); false = stronger model, slower */
  fast?: boolean;
}

export const MAX_PDF_MB = 18;

export function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new AiError("other", "Couldn't read that file."));
    r.readAsDataURL(file);
  });
}

const clean = (a: unknown): string[] => (Array.isArray(a) ? a.map((x) => String(x ?? "").trim()).filter(Boolean) : []);
const s = (x: unknown) => String(x ?? "").trim();

async function sourceParts(input: FiracInput, instruction: string): Promise<GemPart[]> {
  const parts: GemPart[] = [];
  if (input.pdf) {
    if (input.pdf.size > MAX_PDF_MB * 1024 * 1024) throw new AiError("other", `That PDF is over ${MAX_PDF_MB} MB. Paste the relevant text instead, or split the PDF.`);
    parts.push({ inline_data: { mime_type: "application/pdf", data: await toBase64(input.pdf) } });
  } else if (input.text?.trim()) {
    parts.push({ text: `Document:\n\n${input.text.trim().slice(0, 600_000)}` });
  } else {
    throw new AiError("other", "Add a PDF or paste some text first.");
  }
  parts.push({ text: instruction });
  return parts;
}

export async function makeFirac(key: string, input: FiracInput): Promise<Firac> {
  const parts = await sourceParts(
    input,
    (input.short
      ? "Make a SHORT FIRAC: at most 2 bullet points per section, each under 30 words."
      : "Make a full FIRAC: a few clear bullet points per section.") + (input.extra?.trim() ? `\nExtra instruction from the student: ${input.extra.trim()}` : ""),
  );
  const raw = await geminiGenerate(key, { system: SYSTEM, parts, schema: SCHEMA, fast: input.fast !== false });
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(raw);
  } catch {
    throw new AiError("other", "The AI's answer wasn't readable. Try again.");
  }
  const f: Firac = {
    caseName: s(j.caseName),
    citation: s(j.citation),
    court: s(j.court),
    year: s(j.year),
    facts: clean(j.facts),
    issues: clean(j.issues),
    rules: clean(j.rules),
    application: clean(j.application),
    conclusion: clean(j.conclusion),
    ratio: s(j.ratio),
    keyQuotes: clean(j.keyQuotes).slice(0, 3),
  };
  if (![...f.facts, ...f.issues, ...f.rules, ...f.application, ...f.conclusion].length) throw new AiError("other", "Couldn't find a case in that. Check it's a judgment or case note.");
  return f;
}

/* ───────────── summary and custom notes ───────────── */

export interface GenNotes {
  title: string;
  intro: string;
  sections: { heading: string; text: string; points: string[] }[];
}

const NOTES_SCHEMA = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" },
    intro: { type: "STRING" },
    sections: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { heading: { type: "STRING" }, text: { type: "STRING" }, points: strs },
        required: ["heading"],
      },
    },
  },
  required: ["title", "sections"],
};

const NOTES_RULES = `You are a careful law-school study assistant that turns a document into clear study notes.
Rules:
- Use only what the document says. Never invent a citation, case, quote, date or rule. If the document doesn't say it, leave it out.
- Plain, precise sentences a student can revise from.
- Return: a short title; an optional intro (one or two sentences); and sections. Each section has a heading and either some bullet points, or a short paragraph of text, or both. Leave the unused one empty.`;

const SUMMARY_SYSTEM = `${NOTES_RULES}
Task: write a concise summary. Use sections like: Overview, Key points, Important terms or rules, Takeaways. Keep it brief enough to revise from in a few minutes.`;

export type NotesStyle = "firac" | "summary" | "custom";

export async function makeNotes(key: string, input: FiracInput & { style: "summary" | "custom"; prompt?: string }): Promise<GenNotes> {
  const custom = input.style === "custom";
  if (custom && !input.prompt?.trim()) throw new AiError("other", "Write what you want the notes to cover.");
  const parts = await sourceParts(
    input,
    custom ? `Student's instruction: ${input.prompt!.trim()}` : input.extra?.trim() ? `Extra instruction from the student: ${input.extra.trim()}` : "Summarise this document.",
  );
  const system = custom ? `${NOTES_RULES}\nTask: follow the student's instruction as closely as you can, using only the document.` : SUMMARY_SYSTEM;
  const raw = await geminiGenerate(key, { system, parts, schema: NOTES_SCHEMA, fast: input.fast !== false });
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(raw);
  } catch {
    throw new AiError("other", "The AI's answer wasn't readable. Try again.");
  }
  const sections = (Array.isArray(j.sections) ? (j.sections as Record<string, unknown>[]) : [])
    .map((x) => ({ heading: s(x.heading), text: s(x.text), points: clean(x.points) }))
    .filter((x) => x.heading && (x.text || x.points.length));
  const n: GenNotes = { title: s(j.title), intro: s(j.intro), sections };
  if (!n.sections.length && !n.intro) throw new AiError("other", "The AI had nothing to write from that. Try a different instruction or document.");
  return n;
}

export function notesToDoc(n: GenNotes, source: string): JSONContent {
  const content: JSONContent[] = [{ type: "callout", attrs: { emoji: "⚠️" }, content: [para(`AI draft from ${source || "your text"}. Check it against the original before relying on it.`)] }];
  if (n.intro) content.push({ type: "callout", attrs: { emoji: "💡" }, content: [para(n.intro)] });
  for (const sec of n.sections) {
    content.push(h2(sec.heading));
    if (sec.text) content.push(para(sec.text));
    if (sec.points.length) content.push(bullets(sec.points));
  }
  content.push(h2("My notes"), para(""));
  return { type: "doc", content };
}

/* ───────────── into a Notes page ───────────── */

const text = (t: string): JSONContent => ({ type: "text", text: t });
const para = (t: string): JSONContent => (t ? { type: "paragraph", content: [text(t)] } : { type: "paragraph" });
const h2 = (t: string): JSONContent => ({ type: "heading", attrs: { level: 2 }, content: [text(t)] });
const bullets = (items: string[]): JSONContent => ({
  type: "bulletList",
  content: items.map((i) => ({ type: "listItem", content: [para(i)] })),
});

export function firacToDoc(f: Firac, source: string): JSONContent {
  const meta = [f.citation, f.court, f.year].filter(Boolean).join(" · ");
  const content: JSONContent[] = [];
  content.push({ type: "callout", attrs: { emoji: "⚠️" }, content: [para(`AI draft from ${source || "your text"}. Check it against the original judgment before relying on it.`)] });
  if (meta) content.push(para(meta));
  if (f.ratio) content.push({ type: "callout", attrs: { emoji: "⚖️" }, content: [para(`Ratio: ${f.ratio}`)] });
  const sec = (title: string, items: string[]) => {
    if (!items.length) return;
    content.push(h2(title), bullets(items));
  };
  sec("Facts", f.facts);
  sec("Issue", f.issues);
  sec("Rule", f.rules);
  sec("Application", f.application);
  sec("Conclusion", f.conclusion);
  if (f.keyQuotes.length) {
    content.push(h2("Key quotes"));
    f.keyQuotes.forEach((q) => content.push({ type: "blockquote", content: [para(q)] }));
  }
  content.push(h2("My notes"), para(""));
  return { type: "doc", content };
}

/* ───────────── into a Case Brief (short, plain text) ───────────── */

export interface BriefFirac {
  facts: string;
  issue: string;
  rule: string;
  application: string;
  conclusion: string;
}
export const EMPTY_FIRAC: BriefFirac = { facts: "", issue: "", rule: "", application: "", conclusion: "" };

/** The four blocks every Case Brief already has. Rule and Application go together under Reasoning. */
export interface BriefBlocks {
  facts: string;
  issue: string;
  holding: string;
  reasoning: string;
}
const bl = (a: string[]) => a.map((x) => `• ${x}`).join("\n");
export const firacToBlocks = (f: Firac): BriefBlocks => ({
  facts: bl(f.facts),
  issue: bl(f.issues),
  holding: bl(f.conclusion),
  reasoning: [f.rules.length ? `Rule:\n${bl(f.rules)}` : "", f.application.length ? `Application:\n${bl(f.application)}` : ""].filter(Boolean).join("\n"),
});
/** The same, from an older separate FIRAC box. */
export const oldFiracToBlocks = (o: BriefFirac): BriefBlocks => ({
  facts: o.facts,
  issue: o.issue,
  holding: o.conclusion,
  reasoning: [o.rule.trim() ? `Rule:\n${o.rule}` : "", o.application.trim() ? `Application:\n${o.application}` : ""].filter(Boolean).join("\n"),
});

const lines = (a: string[]) => a.map((x) => `• ${x}`).join("\n");
export const firacToBrief = (f: Firac): BriefFirac => ({
  facts: lines(f.facts),
  issue: lines(f.issues),
  rule: lines(f.rules),
  application: lines(f.application),
  conclusion: lines(f.conclusion),
});
