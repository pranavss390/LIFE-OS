/**
 * Customisable keyboard shortcuts for Notes.
 * A combo is written like "Mod-Alt-1": Mod = Ctrl (Windows/Linux) or ⌘ (Mac).
 * User changes are stored in `lifeos:notes-shortcuts` as { actionId: combo | "" }.
 */
import type { Editor } from "@tiptap/core";

export interface ShortcutAction {
  id: string;
  label: string;
  group: "Blocks" | "Format" | "Pages";
  combo: string; // default
  /** editor actions; page actions are handled by the notes screen */
  run?: (e: Editor) => void;
}

const toggleDetails = (e: Editor) =>
  e.isActive("details") ? e.chain().focus().unsetDetails().run() : e.chain().focus().setDetails().updateAttributes("details", { open: true }).run();

export const SHORTCUT_ACTIONS: ShortcutAction[] = [
  { id: "text", label: "Plain text", group: "Blocks", combo: "Mod-Alt-0", run: (e) => e.chain().focus().setParagraph().run() },
  { id: "h1", label: "Heading 1", group: "Blocks", combo: "Mod-Alt-1", run: (e) => e.chain().focus().toggleHeading({ level: 1 }).run() },
  { id: "h2", label: "Heading 2", group: "Blocks", combo: "Mod-Alt-2", run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run() },
  { id: "h3", label: "Heading 3", group: "Blocks", combo: "Mod-Alt-3", run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run() },
  { id: "bullet", label: "Bulleted list", group: "Blocks", combo: "Mod-Shift-8", run: (e) => e.chain().focus().toggleBulletList().run() },
  { id: "numbered", label: "Numbered list", group: "Blocks", combo: "Mod-Shift-7", run: (e) => e.chain().focus().toggleOrderedList().run() },
  { id: "todo", label: "To-do list", group: "Blocks", combo: "Mod-Shift-9", run: (e) => e.chain().focus().toggleTaskList().run() },
  { id: "toggle", label: "Toggle", group: "Blocks", combo: "Mod-Alt-t", run: toggleDetails },
  { id: "callout", label: "Callout", group: "Blocks", combo: "Mod-Alt-k", run: (e) => (e.isActive("callout") ? e.chain().focus().lift("callout").run() : e.chain().focus().setCallout("💡").run()) },
  { id: "quote", label: "Quote", group: "Blocks", combo: "Mod-Shift-b", run: (e) => e.chain().focus().toggleBlockquote().run() },
  { id: "code", label: "Code block", group: "Blocks", combo: "Mod-Alt-c", run: (e) => e.chain().focus().toggleCodeBlock().run() },
  { id: "divider", label: "Divider", group: "Blocks", combo: "Mod-Alt-d", run: (e) => e.chain().focus().setHorizontalRule().run() },
  { id: "highlight", label: "Highlight", group: "Format", combo: "Mod-Shift-h", run: (e) => e.chain().focus().toggleHighlight().run() },
  { id: "strike", label: "Strikethrough", group: "Format", combo: "Mod-Shift-s", run: (e) => e.chain().focus().toggleStrike().run() },
  { id: "inlineCode", label: "Inline code", group: "Format", combo: "Mod-e", run: (e) => e.chain().focus().toggleCode().run() },
  { id: "jump", label: "Jump to page", group: "Pages", combo: "Mod-k" },
  { id: "newPage", label: "New page", group: "Pages", combo: "Mod-Alt-n" },
  { id: "search", label: "Search notes", group: "Pages", combo: "Mod-Shift-f" },
  { id: "sidebar", label: "Show or hide sidebar", group: "Pages", combo: "Mod-\\" },
  { id: "focus", label: "Full-screen writing", group: "Pages", combo: "Mod-Shift-Enter" },
];

/** Fixed ones, shown in the list for reference. */
export const FIXED_SHORTCUTS: [string, string][] = [
  ["Mod-b", "Bold"],
  ["Mod-i", "Italic"],
  ["Mod-u", "Underline"],
  ["Mod-z", "Undo"],
  ["Mod-Shift-z", "Redo"],
  ["Tab", "Indent list item"],
  ["Shift-Tab", "Outdent list item"],
];

export const TYPING_SHORTCUTS: [string, string][] = [
  ["/", "Block menu"],
  ["[[", "Link a page"],
  ["# ", "Heading 1 (## , ### )"],
  ["- ", "Bulleted list"],
  ["1. ", "Numbered list"],
  ["[] ", "To-do"],
  [">> ", "Toggle"],
  ["> ", "Quote"],
  ["```", "Code block"],
  ["---", "Divider"],
];

export type Bindings = Record<string, string>;

export function resolveBindings(custom: Bindings | null | undefined): Bindings {
  const out: Bindings = {};
  for (const a of SHORTCUT_ACTIONS) out[a.id] = custom && a.id in custom ? custom[a.id] : a.combo;
  return out;
}

const KEY_NAMES: Record<string, string> = { Space: "Space", Enter: "Enter", Backquote: "`", Minus: "-", Equal: "=", Slash: "/", Period: ".", Comma: ",", Semicolon: ";", Quote: "'", BracketLeft: "[", BracketRight: "]", Backslash: "\\" };

/** Keyboard event → "Mod-Alt-1". Uses the physical key so Alt/Option combos work on Mac too. Null for a bare modifier. */
export function comboFromEvent(e: KeyboardEvent): string | null {
  let key = "";
  if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3).toLowerCase();
  else if (/^Digit\d$/.test(e.code)) key = e.code.slice(5);
  else if (/^F\d{1,2}$/.test(e.code)) key = e.code;
  else if (KEY_NAMES[e.code]) key = KEY_NAMES[e.code];
  else return null;
  const parts = [];
  if (e.ctrlKey || e.metaKey) parts.push("Mod");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  parts.push(key);
  return parts.join("-");
}

export const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** "Mod-Alt-1" → ["⌘","⌥","1"] on Mac, ["Ctrl","Alt","1"] elsewhere */
export function comboKeys(combo: string): string[] {
  if (!combo) return [];
  const mac = isMac();
  return combo.split("-").map((p) => {
    if (p === "Mod") return mac ? "⌘" : "Ctrl";
    if (p === "Alt") return mac ? "⌥" : "Alt";
    if (p === "Shift") return mac ? "⇧" : "Shift";
    return p.length === 1 ? p.toUpperCase() : p;
  });
}

/** A combo needs Ctrl/⌘ or Alt, so plain typing is never swallowed. */
export const validCombo = (c: string) => /(^|-)(Mod|Alt)-/.test(c) || /^F\d/.test(c.split("-").pop() ?? "");

/** Combos the browser keeps for itself — the page never sees them. */
export const RESERVED = new Set(["Mod-t", "Mod-w", "Mod-n", "Mod-Shift-t", "Mod-Shift-n", "Mod-Shift-w", "Mod-q", "Mod-Tab"]);
