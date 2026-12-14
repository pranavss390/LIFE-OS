"use client";

/** Reads a class timetable (photo, PDF or pasted text) with Gemini and returns weekly blocks. */
import { AiError, geminiGenerate, type GemPart } from "@/lib/ai";
import { toBase64, MAX_PDF_MB } from "@/lib/firac";
import type { Block, Category } from "@/lib/plan";
import { uid } from "@/lib/utils";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SCHEMA = {
  type: "OBJECT",
  properties: {
    classes: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          title: { type: "STRING" },
          days: { type: "ARRAY", items: { type: "STRING", enum: DAYS } },
          start: { type: "STRING" },
          end: { type: "STRING" },
          place: { type: "STRING" },
          category: { type: "STRING", enum: ["study", "body", "mind", "admin"] },
        },
        required: ["title", "days", "start", "end"],
      },
    },
  },
  required: ["classes"],
};

const SYSTEM = `You read a student's weekly class timetable and list every class or fixed commitment as a recurring weekly slot.
Rules:
- One entry per class. If the same class meets on several days at the same time, list those days in "days".
- Times are 24-hour HH:MM (convert 2pm to 14:00). If only a start time is shown, assume a 1-hour class.
- "title" is the subject or course name (add the type, e.g. Lecture, Tutorial, Lab, if shown). "place" is the room or building if shown, else empty.
- "category" is "study" for classes, tutorials, labs and reading; "body" for sport or gym; "mind" for meditation or wellbeing; "admin" for meetings and errands. Default to "study".
- Use only what the timetable shows. Don't invent classes. Apply any extra instruction from the student (e.g. skip a subject, only certain days).`;

export interface TimetableInput {
  file: File | null;
  text: string;
  extra: string;
}

const MAX_MB = MAX_PDF_MB;

export async function readTimetable(key: string, input: TimetableInput): Promise<Block[]> {
  const parts: GemPart[] = [];
  if (input.file) {
    if (input.file.size > MAX_MB * 1024 * 1024) throw new AiError("other", `That file is over ${MAX_MB} MB. Use a smaller photo or paste the text.`);
    const mime = input.file.type || (/\.pdf$/i.test(input.file.name) ? "application/pdf" : "image/jpeg");
    parts.push({ inline_data: { mime_type: mime, data: await toBase64(input.file) } });
  }
  if (input.text.trim()) parts.push({ text: `Timetable text:\n\n${input.text.trim().slice(0, 100_000)}` });
  if (!parts.length) throw new AiError("other", "Add a photo, PDF or pasted text of your timetable first.");
  parts.push({ text: input.extra.trim() ? `Extra instruction from the student: ${input.extra.trim()}` : "List every class in this timetable." });
  const raw = await geminiGenerate(key, { system: SYSTEM, parts, schema: SCHEMA, fast: true });
  let j: { classes?: Record<string, unknown>[] };
  try {
    j = JSON.parse(raw);
  } catch {
    throw new AiError("other", "The AI's answer wasn't readable. Try again.");
  }
  const HHMM = /^([01]?\d|2[0-3]):[0-5]\d$/;
  const pad = (t: string) => (t.length === 4 ? "0" + t : t);
  const out: Block[] = [];
  for (const c of j.classes ?? []) {
    const days = (Array.isArray(c.days) ? c.days : []).map((d) => DAYS.indexOf(String(d))).filter((n) => n >= 0);
    let start = String(c.start ?? "").trim();
    let end = String(c.end ?? "").trim();
    if (!HHMM.test(start)) continue;
    start = pad(start);
    if (!HHMM.test(end)) {
      const [h, m] = start.split(":").map(Number);
      end = `${String(Math.min(23, h + 1)).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    }
    end = pad(end);
    if (end <= start || !days.length || !String(c.title ?? "").trim()) continue;
    const cat = ["study", "body", "mind", "admin"].includes(String(c.category)) ? (c.category as Category) : "study";
    const place = String(c.place ?? "").trim();
    out.push({ id: uid(), start, end, title: String(c.title).trim(), category: cat, days: [...new Set(days)], ...(place ? { place } : {}), src: "timetable" });
  }
  if (!out.length) throw new AiError("other", "I couldn't find any classes in that. Try a clearer photo or paste the text.");
  return out;
}
