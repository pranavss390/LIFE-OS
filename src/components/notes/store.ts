/**
 * Notes storage. Courses and the page list live under `lifeos:notes-courses` and
 * `lifeos:notes-pages`; each page's content is its own key, `lifeos:notes-doc:<id>`,
 * so typing in one page never rewrites the others. All of it stays on this device
 * and is included in backups (everything under the `lifeos:` prefix is).
 */
import type { JSONContent } from "@tiptap/react";

export interface Course {
  id: string;
  name: string;
  color: string; // a theme colour name
  collapsed?: boolean;
  createdAt: number;
}

export interface PageMeta {
  id: string;
  courseId: string;
  parentId: string | null;
  title: string;
  icon: string;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
  order: number;
}

export const COURSE_COLORS = ["gold", "oxblood", "racing", "parchment", "slate", "plum"] as const;
export const COURSE_COLOR_CLASS: Record<string, string> = {
  gold: "bg-gold",
  oxblood: "bg-oxblood-500",
  racing: "bg-racing-500",
  parchment: "bg-parchment",
  slate: "bg-[#6B7C8F]",
  plum: "bg-[#8A5A83]",
};

export const PAGE_ICONS = ["📄", "📝", "📚", "⚖️", "🏛️", "📜", "🧠", "💡", "📌", "🗂️", "🔖", "✍️", "📖", "🧾", "🎓", "🗓️", "⭐", "❓", "🔍", "🧩"];

const P = "lifeos:";
const DOC = (id: string) => `${P}notes-doc:${id}`;

export const nid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function readDoc(id: string): JSONContent | null {
  try {
    const raw = localStorage.getItem(DOC(id));
    return raw ? (JSON.parse(raw) as JSONContent) : null;
  } catch {
    return null;
  }
}

/** Returns false when the browser refuses (storage full). */
export function writeDoc(id: string, doc: JSONContent) {
  try {
    localStorage.setItem(DOC(id), JSON.stringify(doc));
    return true;
  } catch {
    return false;
  }
}

/** Remember deleted ids so a sync merge between devices doesn't bring them back. */
export function trashIds(ids: string[]) {
  try {
    const cur = JSON.parse(localStorage.getItem(`${P}notes-trash`) || "[]") as string[];
    localStorage.setItem(`${P}notes-trash`, JSON.stringify([...new Set([...cur, ...ids])].slice(-3000)));
  } catch {}
}

export function deleteDoc(id: string) {
  try {
    localStorage.removeItem(DOC(id));
  } catch {}
}

/* ── Plain text, for search, word counts and backlinks ── */

export function docText(node: JSONContent | null | undefined): string {
  if (!node) return "";
  if (node.type === "text") return node.text ?? "";
  const inner = (node.content ?? []).map(docText).join(node.type === "doc" || isBlock(node.type) ? "\n" : "");
  return inner;
}

function isBlock(t?: string) {
  return !!t && !["text", "hardBreak"].includes(t) && !t.endsWith("Mark");
}

export function wordCount(doc: JSONContent | null) {
  const t = docText(doc).trim();
  return t ? t.split(/\s+/).length : 0;
}

export function linksIn(node: JSONContent | null | undefined, out = new Set<string>()) {
  if (!node) return out;
  for (const m of node.marks ?? []) {
    const href = m.attrs?.href as string | undefined;
    if (m.type === "link" && href?.startsWith("#note:")) out.add(href.slice(6));
  }
  (node.content ?? []).forEach((c) => linksIn(c, out));
  return out;
}

/* ── Markdown export ── */

function inline(nodes: JSONContent[] = []): string {
  return nodes
    .map((n) => {
      if (n.type === "hardBreak") return "  \n";
      let t = n.text ?? "";
      for (const m of n.marks ?? []) {
        if (m.type === "code") t = "`" + t + "`";
        else if (m.type === "bold") t = `**${t}**`;
        else if (m.type === "italic") t = `*${t}*`;
        else if (m.type === "strike") t = `~~${t}~~`;
        else if (m.type === "highlight") t = `==${t}==`;
        else if (m.type === "underline") t = `<u>${t}</u>`;
        else if (m.type === "link") t = `[${t}](${m.attrs?.href ?? ""})`;
      }
      return t;
    })
    .join("");
}

function block(n: JSONContent, indent = "", resolveTitle: (id: string) => string): string {
  const kids = n.content ?? [];
  const all = (sep = "\n\n", ind = indent) => kids.map((k) => block(k, ind, resolveTitle)).filter(Boolean).join(sep);
  switch (n.type) {
    case "paragraph":
      return indent + inline(kids);
    case "heading":
      return "#".repeat(n.attrs?.level ?? 1) + " " + inline(kids);
    case "bulletList":
      return kids.map((li) => listItem(li, indent, "- ", resolveTitle)).join("\n");
    case "orderedList":
      return kids.map((li, i) => listItem(li, indent, `${(n.attrs?.start ?? 1) + i}. `, resolveTitle)).join("\n");
    case "taskList":
      return kids.map((li) => listItem(li, indent, li.attrs?.checked ? "- [x] " : "- [ ] ", resolveTitle)).join("\n");
    case "blockquote":
      return all("\n\n").split("\n").map((l) => "> " + l).join("\n");
    case "callout":
      return (`${n.attrs?.emoji ?? "💡"} ` + all("\n\n")).split("\n").map((l) => "> " + l).join("\n");
    case "codeBlock":
      return "```" + (n.attrs?.language ?? "") + "\n" + kids.map((k) => k.text ?? "").join("") + "\n```";
    case "horizontalRule":
      return "---";
    case "details": {
      const summary = kids.find((k) => k.type === "detailsSummary");
      const body = kids.find((k) => k.type === "detailsContent");
      return `<details>\n<summary>${inline(summary?.content)}</summary>\n\n${(body?.content ?? []).map((k) => block(k, "", resolveTitle)).join("\n\n")}\n\n</details>`;
    }
    case "table": {
      const rows = kids.map((r) => (r.content ?? []).map((c) => (c.content ?? []).map((p) => inline(p.content)).join(" ").replace(/\|/g, "\\|")));
      if (!rows.length) return "";
      const w = Math.max(...rows.map((r) => r.length));
      const line = (r: string[]) => "| " + Array.from({ length: w }, (_, i) => r[i] ?? "").join(" | ") + " |";
      return [line(rows[0]), "| " + Array(w).fill("---").join(" | ") + " |", ...rows.slice(1).map(line)].join("\n");
    }
    default:
      return all();
  }
}

function listItem(li: JSONContent, indent: string, bullet: string, resolveTitle: (id: string) => string) {
  const [first, ...rest] = li.content ?? [];
  const head = indent + bullet + (first ? inline(first.content) : "");
  const tail = rest.map((k) => block(k, indent + "  ", resolveTitle)).join("\n");
  return tail ? head + "\n" + tail : head;
}

export function toMarkdown(title: string, doc: JSONContent | null, resolveTitle: (id: string) => string = (id) => id) {
  const body = (doc?.content ?? []).map((n) => block(n, "", resolveTitle)).filter((s) => s !== undefined).join("\n\n");
  // turn internal page links into Obsidian-style [[links]]
  return `# ${title}\n\n${body}`.replace(/\n{3,}/g, "\n\n").replace(/\[([^\]]+)\]\(#note:([a-z0-9]+)\)/g, (_, text, id) => `[[${resolveTitle(id) || text}]]`) + "\n";
}

export function download(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  a.download = name.replace(/[\\/:*?"<>|]+/g, "-").slice(0, 80) + ".md";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ── Starter content ── */

const t = (text: string, marks?: JSONContent["marks"]): JSONContent => ({ type: "text", text, ...(marks ? { marks } : {}) });
const p = (...c: JSONContent[]): JSONContent => ({ type: "paragraph", content: c });
const h = (level: number, text: string): JSONContent => ({ type: "heading", attrs: { level }, content: [t(text)] });
const ul = (...items: string[]): JSONContent => ({ type: "bulletList", content: items.map((i) => ({ type: "listItem", content: [p(t(i))] })) });
const todo = (...items: [string, boolean][]): JSONContent => ({
  type: "taskList",
  content: items.map(([i, checked]) => ({ type: "taskItem", attrs: { checked }, content: [p(t(i))] })),
});
const toggle = (summary: string, ...body: JSONContent[]): JSONContent => ({
  type: "details",
  content: [{ type: "detailsSummary", content: [t(summary)] }, { type: "detailsContent", content: body }],
});
const callout = (emoji: string, ...body: JSONContent[]): JSONContent => ({ type: "callout", attrs: { emoji }, content: body });

export const LECTURE_TEMPLATE: JSONContent[] = [
  callout("🎯", p(t("Aim of today's lecture: "))),
  h(2, "Key concepts"),
  ul(""),
  h(2, "Notes"),
  p(),
  h(2, "Cases & authorities"),
  toggle("Case name", p(t("Facts · Issue · Held · Ratio"))),
  h(2, "Questions to follow up"),
  todo(["", false]),
  h(2, "Summary"),
  p(),
];

export function seedNotes(): { courses: Course[]; pages: PageMeta[]; docs: Record<string, JSONContent> } {
  const now = Date.now();
  const c1: Course = { id: nid(), name: "Getting started", color: "gold", createdAt: now };
  const c2: Course = { id: nid(), name: "Contract Law", color: "oxblood", createdAt: now + 1 };
  const welcome = nid();
  const lecture = nid();
  const pages: PageMeta[] = [
    { id: welcome, courseId: c1.id, parentId: null, title: "Welcome to your notebook", icon: "✍️", pinned: true, createdAt: now, updatedAt: now, order: 0 },
    { id: lecture, courseId: c2.id, parentId: null, title: "Week 1 · Offer & acceptance", icon: "⚖️", createdAt: now, updatedAt: now, order: 0 },
  ];
  const docs: Record<string, JSONContent> = {
    [welcome]: {
      type: "doc",
      content: [
        p(t("Notes are grouped by "), t("course", [{ type: "bold" }]), t(". Each course holds pages, and pages can have sub-pages.")),
        callout("💡", p(t("Type "), t("/", [{ type: "code" }]), t(" anywhere for headings, toggles, to-dos, callouts, tables and more."))),
        h(2, "Writing shortcuts"),
        ul("# , ## , ### at the start of a line make headings", "- or * starts a bullet list, 1. a numbered list", "[] starts a to-do", "> makes a quote, ``` a code block, --- a divider", "Select text to bold, highlight or link it"),
        h(2, "Linking pages"),
        p(t("Type "), t("[[", [{ type: "code" }]), t(" to link to another page, like "), t("Week 1 · Offer & acceptance", [{ type: "link", attrs: { href: `#note:${lecture}` } }]), t(". Pages show what links to them at the bottom.")),
        toggle("Click the arrow to open a toggle", p(t("Toggles hide detail until you need it — perfect for case facts or exam answers."))),
        h(2, "Try it"),
        todo(["Create a course for each subject", false], ["Add this week's lecture with the Lecture notes template", false], ["Press Ctrl/⌘ + K to jump between pages", false]),
      ],
    },
    [lecture]: {
      type: "doc",
      content: [
        callout("🎯", p(t("Aim: when does a binding contract come into existence?"))),
        h(2, "Key concepts"),
        ul("Offer vs invitation to treat", "Acceptance must be communicated", "Postal rule"),
        h(2, "Cases & authorities"),
        toggle("Carlill v Carbolic Smoke Ball Co [1893]", p(t("Unilateral offer to the world; performance is acceptance."))),
        toggle("Fisher v Bell [1961]", p(t("Goods displayed in a shop window are an invitation to treat."))),
        h(2, "Questions to follow up"),
        todo(["Does the postal rule apply to email?", false]),
      ],
    },
  };
  return { courses: [c1, c2], pages, docs };
}
