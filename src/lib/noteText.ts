/** Plain text or light Markdown → a Notes page, for text the assistant writes. */
import type { JSONContent } from "@tiptap/react";

function inline(s: string): JSONContent[] {
  const out: JSONContent[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\*([^*\s](?:[^*]*[^*\s])?)\*/g;
  let at = 0;
  for (const m of s.matchAll(re)) {
    if (m.index > at) out.push({ type: "text", text: s.slice(at, m.index) });
    out.push({ type: "text", text: m[1] ?? m[2] ?? m[3], marks: [{ type: m[1] ? "bold" : m[2] ? "code" : "italic" }] });
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push({ type: "text", text: s.slice(at) });
  return out;
}
const para = (s: string): JSONContent => (s ? { type: "paragraph", content: inline(s) } : { type: "paragraph" });

export function textToBlocks(text: string): JSONContent[] {
  const out: JSONContent[] = [];
  const item = (list: string, node: JSONContent) => {
    const last = out[out.length - 1];
    if (last?.type === list) last.content!.push(node);
    else out.push({ type: list, content: [node] });
  };
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^(#{1,3})\s+(.+)$/))) out.push({ type: "heading", attrs: { level: m[1].length }, content: inline(m[2]) });
    else if ((m = line.match(/^(?:[-*]\s+)?\[([ xX])\]\s+(.+)$/))) item("taskList", { type: "taskItem", attrs: { checked: m[1] !== " " }, content: [para(m[2])] });
    else if ((m = line.match(/^[-*•]\s+(.+)$/))) item("bulletList", { type: "listItem", content: [para(m[1])] });
    else if ((m = line.match(/^\d+[.)]\s+(.+)$/))) item("orderedList", { type: "listItem", content: [para(m[1])] });
    else if ((m = line.match(/^>\s*(.+)$/))) out.push({ type: "blockquote", content: [para(m[1])] });
    else out.push(para(line));
  }
  return out.length ? out : [{ type: "paragraph" }];
}

/** Swap wording inside a page, leaving formatting alone. Returns the new page and how many places changed. */
export function replaceText(doc: JSONContent, find: string, next: string): { doc: JSONContent; n: number } {
  let n = 0;
  const walk = (node: JSONContent): JSONContent | null => {
    if (node.type === "text") {
      const parts = (node.text ?? "").split(find);
      n += parts.length - 1;
      const text = parts.join(next);
      return text ? { ...node, text } : null; // the editor refuses empty text
    }
    return node.content ? { ...node, content: node.content.map(walk).filter((c): c is JSONContent => !!c) } : node;
  };
  return { doc: walk(doc)!, n };
}
