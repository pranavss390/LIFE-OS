"use client";

/**
 * Reads an attendance report (a DigiCampus screenshot, a downloaded PDF or pasted text) with
 * Gemini and returns per-course totals. Nothing logs in anywhere: the student opens the
 * portal themselves and hands over what it shows.
 */
import { AiError, geminiGenerate, type GemPart } from "@/lib/ai";
import { toBase64, MAX_PDF_MB } from "@/lib/firac";

const SCHEMA = {
  type: "OBJECT",
  properties: {
    courses: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          held: { type: "INTEGER" },
          attended: { type: "INTEGER" },
        },
        required: ["name", "held", "attended"],
      },
    },
  },
  required: ["courses"],
};

const SYSTEM = `You read a student's attendance report from a college portal (often DigiCampus / Digiicampus, formerly CollPoll) and list each course's totals.
Rules:
- One entry per course or subject. "name" is the course name as shown (drop course codes unless that is all there is).
- "held" is the number of classes conducted / held / total. "attended" is the number attended / present (count "late" or "OD" / duty leave as attended only if the report counts them as present).
- If only a percentage and one count are shown, work out the other count. If a course has no numbers, leave it out.
- Use only what the report shows. Don't invent courses.`;

export interface FoundCourse {
  name: string;
  held: number;
  attended: number;
}

export async function readAttendance(key: string, input: { file: File | null; text: string }): Promise<FoundCourse[]> {
  const parts: GemPart[] = [];
  if (input.file) {
    if (input.file.size > MAX_PDF_MB * 1024 * 1024) throw new AiError("other", `That file is over ${MAX_PDF_MB} MB. Use a smaller screenshot or paste the text.`);
    const mime = input.file.type || (/\.pdf$/i.test(input.file.name) ? "application/pdf" : "image/jpeg");
    parts.push({ inline_data: { mime_type: mime, data: await toBase64(input.file) } });
  }
  if (input.text.trim()) parts.push({ text: `Attendance report text:\n\n${input.text.trim().slice(0, 100_000)}` });
  if (!parts.length) throw new AiError("other", "Add a screenshot, PDF or pasted text of your attendance first.");
  parts.push({ text: "List every course's attendance totals." });
  const raw = await geminiGenerate(key, { system: SYSTEM, parts, schema: SCHEMA, fast: true });
  let j: { courses?: Record<string, unknown>[] };
  try {
    j = JSON.parse(raw);
  } catch {
    throw new AiError("other", "The AI's answer wasn't readable. Try again.");
  }
  const out: FoundCourse[] = [];
  for (const c of j.courses ?? []) {
    const name = String(c.name ?? "").trim();
    const held = Math.round(Number(c.held));
    const attended = Math.round(Number(c.attended));
    if (!name || !Number.isFinite(held) || !Number.isFinite(attended) || held < 0 || attended < 0 || attended > held) continue;
    out.push({ name, held, attended });
  }
  if (!out.length) throw new AiError("other", "I couldn't find any attendance numbers in that. Try a clearer screenshot or paste the text.");
  return out;
}
