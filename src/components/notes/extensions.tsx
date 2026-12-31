"use client";

import { Extension, Node, mergeAttributes, type Editor, type Range } from "@tiptap/core";
import { ReactRenderer } from "@tiptap/react";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import { PluginKey } from "@tiptap/pm/state";
import { InputRule } from "@tiptap/core";
import {
  ChevronRight,
  Code2,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Lightbulb,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  NotebookPen,
  Quote,
  Table2,
  TriangleAlert,
  Type,
  type LucideIcon,
} from "lucide-react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { LECTURE_TEMPLATE } from "./store";
import { Plugin } from "@tiptap/pm/state";
import { SHORTCUT_ACTIONS, comboFromEvent, type Bindings } from "./shortcuts";

/** Runs the user's own key combinations (Notes → Shortcuts). Checked live, so changes apply at once. */
export const CustomShortcuts = Extension.create<{ bindings: () => Bindings }>({
  name: "customShortcuts",
  priority: 1000,
  addOptions() {
    return { bindings: () => ({}) };
  },
  addProseMirrorPlugins() {
    const editor = this.editor;
    const opts = this.options;
    return [
      new Plugin({
        props: {
          handleKeyDown: (_view, event) => {
            if (!(event.ctrlKey || event.metaKey || event.altKey)) return false;
            const combo = comboFromEvent(event);
            if (!combo) return false;
            const b = opts.bindings();
            const action = SHORTCUT_ACTIONS.find((a) => a.run && b[a.id] === combo);
            if (!action) return false;
            event.preventDefault();
            action.run!(editor);
            return true;
          },
        },
      }),
    ];
  },
});

/* ── Callout: a highlighted box with an emoji, like Notion's ── */

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    callout: { setCallout: (emoji?: string) => ReturnType };
  }
}

export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return { emoji: { default: "💡", parseHTML: (el) => el.getAttribute("data-emoji") || "💡" } };
  },
  parseHTML() {
    return [{ tag: "div[data-callout]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-callout": "", "data-emoji": node.attrs.emoji, class: "callout" }),
      ["span", { class: "callout-emoji", contenteditable: "false" }, node.attrs.emoji],
      ["div", { class: "callout-body" }, 0],
    ];
  },
  addCommands() {
    return {
      setCallout:
        (emoji = "💡") =>
        ({ commands }) =>
          commands.wrapIn(this.name, { emoji }),
    };
  },
});

/** Notion-style shortcut: typing ">> " at the start of a line makes a toggle. */
export const ToggleShortcut = Extension.create({
  name: "toggleShortcut",
  addInputRules() {
    return [
      new InputRule({
        find: /^(?:>>|»)\s$/,
        handler: ({ range, chain }) => {
          chain().deleteRange(range).setDetails().updateAttributes("details", { open: true }).run();
        },
      }),
    ];
  },
});

/* ── Popup list shared by the / menu and [[ page links ── */

export interface MenuItem {
  title: string;
  hint?: string;
  icon?: LucideIcon;
  emoji?: string;
  group?: string;
  run: (editor: Editor, range: Range) => void;
}

interface MenuProps {
  items: MenuItem[];
  command: (item: MenuItem) => void;
  empty: string;
}
export interface MenuHandle {
  onKeyDown: (e: KeyboardEvent) => boolean;
}

export const CommandList = forwardRef<MenuHandle, MenuProps>(function CommandList({ items, command, empty }, ref) {
  const [index, setIndex] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => setIndex(0), [items]);
  useEffect(() => {
    list.current?.querySelector(`[data-i="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }, [index]);
  useImperativeHandle(ref, () => ({
    onKeyDown: (e) => {
      if (!items.length) return false;
      if (e.key === "ArrowDown") return setIndex((i) => (i + 1) % items.length), true;
      if (e.key === "ArrowUp") return setIndex((i) => (i + items.length - 1) % items.length), true;
      if (e.key === "Enter" || e.key === "Tab") return command(items[index]), true;
      return false;
    },
  }));

  let lastGroup = "";
  return (
    <div ref={list} className="notes-menu glass max-h-80 w-72 overflow-y-auto p-1.5 border-parchment" role="listbox">
      {items.length === 0 && <p className="px-3 py-2 text-sm text-parchment-muted">{empty}</p>}
      {items.map((it, i) => {
        const header = it.group && it.group !== lastGroup ? it.group : null;
        lastGroup = it.group ?? lastGroup;
        const Icon = it.icon;
        return (
          <div key={it.title + i}>
            {header && <p className="eyebrow px-2.5 pb-1 pt-2">{header}</p>}
            <button
              data-i={i}
              role="option"
              aria-selected={i === index}
              onMouseEnter={() => setIndex(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                command(it);
              }}
              className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left transition ${i === index ? "bg-gold/15 text-parchment" : "text-parchment-dim"}`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-parchment/[0.14] bg-obsidian-950/60 text-gold">
                {Icon ? <Icon size={16} /> : <span className="text-base">{it.emoji}</span>}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm">{it.title}</span>
                {it.hint && <span className="font-sans block truncate text-[13px] text-parchment-muted">{it.hint}</span>}
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
});

/** Shows a CommandList under the caret and routes keys to it. */
function popupRenderer(empty: string) {
  return () => {
    let r: ReactRenderer<MenuHandle, MenuProps> | null = null;
    const place = (props: SuggestionProps<MenuItem, MenuItem>) => {
      const rect = props.clientRect?.();
      if (!rect || !r) return;
      const el = r.element as HTMLElement;
      const below = window.innerHeight - rect.bottom > 340;
      el.style.position = "fixed";
      el.style.zIndex = "95";
      el.style.left = `${Math.min(rect.left, window.innerWidth - 300)}px`;
      el.style.top = below ? `${rect.bottom + 6}px` : "";
      el.style.bottom = below ? "" : `${window.innerHeight - rect.top + 6}px`;
    };
    return {
      onStart: (props: SuggestionProps<MenuItem, MenuItem>) => {
        r = new ReactRenderer(CommandList, { editor: props.editor, props: { items: props.items, command: props.command, empty } });
        document.body.appendChild(r.element);
        place(props);
      },
      onUpdate: (props: SuggestionProps<MenuItem, MenuItem>) => {
        r?.updateProps({ items: props.items, command: props.command, empty });
        place(props);
      },
      onKeyDown: ({ event }: { event: KeyboardEvent }) => {
        if (event.key === "Escape") {
          r?.element.remove();
          return true;
        }
        return r?.ref?.onKeyDown(event) ?? false;
      },
      onExit: () => {
        r?.element.remove();
        r?.destroy();
        r = null;
      },
    };
  };
}

/* ── The / menu ── */

const block = (fn: (e: Editor) => void) => (editor: Editor, range: Range) => {
  editor.chain().focus().deleteRange(range).run();
  fn(editor);
};

export const SLASH_ITEMS: MenuItem[] = [
  { group: "Basic blocks", title: "Text", hint: "Plain paragraph", icon: Type, run: block((e) => e.chain().focus().setParagraph().run()) },
  { group: "Basic blocks", title: "Heading 1", hint: "#  Big section heading", icon: Heading1, run: block((e) => e.chain().focus().setHeading({ level: 1 }).run()) },
  { group: "Basic blocks", title: "Heading 2", hint: "##  Medium heading", icon: Heading2, run: block((e) => e.chain().focus().setHeading({ level: 2 }).run()) },
  { group: "Basic blocks", title: "Heading 3", hint: "###  Small heading", icon: Heading3, run: block((e) => e.chain().focus().setHeading({ level: 3 }).run()) },
  { group: "Basic blocks", title: "Bulleted list", hint: "-  Simple list", icon: List, run: block((e) => e.chain().focus().toggleBulletList().run()) },
  { group: "Basic blocks", title: "Numbered list", hint: "1.  Ordered list", icon: ListOrdered, run: block((e) => e.chain().focus().toggleOrderedList().run()) },
  { group: "Basic blocks", title: "To-do list", hint: "[]  Tick boxes", icon: ListChecks, run: block((e) => e.chain().focus().toggleTaskList().run()) },
  { group: "Basic blocks", title: "Toggle", hint: ">>  Hide details inside", icon: ChevronRight, run: block((e) => e.chain().focus().setDetails().updateAttributes("details", { open: true }).run()) },
  { group: "Basic blocks", title: "Quote", hint: ">  Quotation", icon: Quote, run: block((e) => e.chain().focus().toggleBlockquote().run()) },
  { group: "Basic blocks", title: "Divider", hint: "---  Horizontal line", icon: Minus, run: block((e) => e.chain().focus().setHorizontalRule().run()) },
  { group: "Callouts", title: "Callout", hint: "Highlighted note", icon: Lightbulb, run: block((e) => e.chain().focus().setCallout("💡").run()) },
  { group: "Callouts", title: "Warning", hint: "Watch out", icon: TriangleAlert, run: block((e) => e.chain().focus().setCallout("⚠️").run()) },
  { group: "Callouts", title: "Exam tip", hint: "Remember for the exam", emoji: "🎓", run: block((e) => e.chain().focus().setCallout("🎓").run()) },
  { group: "Callouts", title: "Key case", hint: "A case to know", emoji: "⚖️", run: block((e) => e.chain().focus().setCallout("⚖️").run()) },
  { group: "Advanced", title: "Code block", hint: "```  Monospaced", icon: Code2, run: block((e) => e.chain().focus().toggleCodeBlock().run()) },
  {
    group: "Advanced",
    title: "Table",
    hint: "3 × 3 grid",
    icon: Table2,
    run: block((e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()),
  },
  {
    group: "Advanced",
    title: "Link to page",
    hint: "[[  Another note",
    icon: FileText,
    run: (e, range) => e.chain().focus().deleteRange(range).insertContent("[[").run(),
  },
  { group: "Templates", title: "Lecture notes", hint: "Aims, concepts, cases, questions", icon: NotebookPen, run: block((e) => e.chain().focus().insertContent(LECTURE_TEMPLATE).run()) },
];

export const SlashCommand = Extension.create({
  name: "slashCommand",
  addProseMirrorPlugins() {
    return [
      Suggestion<MenuItem, MenuItem>({
        editor: this.editor,
        pluginKey: new PluginKey("slash"),
        char: "/",
        startOfLine: false,
        allowedPrefixes: [" "],
        items: ({ query }) => {
          const q = query.toLowerCase();
          return SLASH_ITEMS.filter((i) => (i.title + " " + (i.hint ?? "") + " " + (i.group ?? "")).toLowerCase().includes(q));
        },
        command: ({ editor, range, props }) => props.run(editor, range),
        allow: ({ state, range }) => {
          // not inside code blocks
          const $from = state.doc.resolve(range.from);
          return $from.parent.type.name !== "codeBlock";
        },
        render: popupRenderer("No matching block"),
      }),
    ];
  },
});

/* ── [[ links to other pages ── */

export interface PageRef {
  id: string;
  title: string;
  icon: string;
  course: string;
}

export const PageLinks = Extension.create<{ pages: () => PageRef[]; create: (title: string) => PageRef }>({
  name: "pageLinks",
  addOptions() {
    return { pages: () => [], create: (title: string) => ({ id: "", title, icon: "📄", course: "" }) };
  },
  addProseMirrorPlugins() {
    const opts = this.options;
    const link = (editor: Editor, range: Range, page: PageRef) =>
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent([
          { type: "text", text: page.title || "Untitled", marks: [{ type: "link", attrs: { href: `#note:${page.id}` } }] },
          { type: "text", text: " " },
        ])
        .run();
    return [
      Suggestion<MenuItem, MenuItem>({
        editor: this.editor,
        pluginKey: new PluginKey("pagelinks"),
        char: "[[",
        allowSpaces: true,
        allowedPrefixes: null,
        items: ({ query }) => {
          const q = query.toLowerCase().replace(/\]+$/, "").trim();
          const found = opts
            .pages()
            .filter((p) => (p.title || "Untitled").toLowerCase().includes(q))
            .slice(0, 8)
            .map<MenuItem>((p) => ({ title: p.title || "Untitled", hint: p.course, emoji: p.icon, group: "Link to page", run: (e, r) => link(e, r, p) }));
          if (q)
            found.push({
              title: `New page “${query.replace(/\]+$/, "").trim()}”`,
              hint: "Create it in this course",
              emoji: "＋",
              group: "Create",
              run: (e, r) => link(e, r, opts.create(query.replace(/\]+$/, "").trim())),
            });
          return found;
        },
        command: ({ editor, range, props }) => props.run(editor, range),
        render: popupRenderer("No pages yet"),
      }),
    ];
  },
});
