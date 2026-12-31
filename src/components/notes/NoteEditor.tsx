"use client";

import { askText } from "@/components/ui/Feedback";
import { SYNC_APPLIED } from "@/lib/sync";
import { EditorContent, useEditor, type Editor, type JSONContent } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Details, DetailsContent, DetailsSummary } from "@tiptap/extension-details";
import { Highlight } from "@tiptap/extension-highlight";
import { Placeholder } from "@tiptap/extensions";
import { TableKit } from "@tiptap/extension-table";
import { Typography } from "@tiptap/extension-typography";
import {
  Bold,
  ChevronRight,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  Lightbulb,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Table2,
  Underline,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { Callout, CustomShortcuts, PageLinks, SlashCommand, ToggleShortcut, type PageRef } from "./extensions";
import type { Bindings } from "./shortcuts";
import { readDoc, writeDoc } from "./store";

interface Props {
  pageId: string;
  pages: () => PageRef[];
  createPage: (title: string) => PageRef;
  openPage: (id: string) => void;
  onSaved: (doc: JSONContent, ok: boolean) => void;
  bindings: () => Bindings;
}

export function NoteEditor({ pageId, pages, createPage, openPage, onSaved, bindings }: Props) {
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<JSONContent | null>(null);
  const cb = useRef({ pages, createPage, openPage, onSaved, bindings });
  cb.current = { pages, createPage, openPage, onSaved, bindings };

  const flush = () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (pending.current) {
      const doc = pending.current;
      pending.current = null;
      cb.current.onSaved(doc, writeDoc(pageId, doc));
    }
  };

  const editor = useEditor(
    {
      immediatelyRender: false,
      shouldRerenderOnTransaction: true,
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
          link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
        }),
        TaskList,
        TaskItem.configure({ nested: true }),
        Details.configure({ persist: true, HTMLAttributes: { class: "toggle" } }),
        DetailsSummary,
        DetailsContent,
        Highlight.configure({ HTMLAttributes: { class: "mark" } }),
        TableKit.configure({ table: { resizable: false } }),
        // keep smart quotes, dashes, ellipses and arrows; legal writing needs "(c)", "<<", "1/2" left alone
        Typography.configure({
          copyright: false,
          registeredTrademark: false,
          trademark: false,
          servicemark: false,
          oneHalf: false,
          oneQuarter: false,
          threeQuarters: false,
          laquo: false,
          raquo: false,
          plusMinus: false,
          notEqual: false,
          superscriptTwo: false,
          superscriptThree: false,
        }),
        Callout,
        ToggleShortcut,
        SlashCommand,
        CustomShortcuts.configure({ bindings: () => cb.current.bindings() }),
        PageLinks.configure({ pages: () => cb.current.pages(), create: (t) => cb.current.createPage(t) }),
        Placeholder.configure({
          includeChildren: true,
          placeholder: ({ node }) =>
            node.type.name === "heading" ? `Heading ${node.attrs.level}` : node.type.name === "detailsSummary" ? "Toggle title" : "Type / for blocks, [[ to link a page…",
        }),
      ],
      content: readDoc(pageId) ?? { type: "doc", content: [{ type: "paragraph" }] },
      editorProps: {
        attributes: { class: "notes-prose", spellcheck: "true" },
        handleClick: (_view, _pos, event) => {
          const a = (event.target as HTMLElement).closest("a");
          const href = a?.getAttribute("href");
          if (!href) return false;
          if (href.startsWith("#note:")) {
            event.preventDefault();
            cb.current.openPage(href.slice(6));
            return true;
          }
          if (event.metaKey || event.ctrlKey) {
            window.open(href, "_blank", "noopener");
            return true;
          }
          return false;
        },
      },
      onUpdate: ({ editor }) => {
        pending.current = editor.getJSON();
        if (saveTimer.current) clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(flush, 400);
      },
    },
    [pageId],
  );

  // save whatever is pending when switching pages or leaving
  useEffect(() => {
    const onHide = () => flush();
    window.addEventListener("beforeunload", onHide);
    return () => {
      window.removeEventListener("beforeunload", onHide);
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId]);

  // Another device changed this page (Pro sync): show it, unless you're typing here.
  useEffect(() => {
    if (!editor) return;
    const on = (e: Event) => {
      const keys = (e as CustomEvent<string[]>).detail;
      if (!keys.includes(`lifeos:notes-doc:${pageId}`) || pending.current || editor.isFocused) return;
      const doc = readDoc(pageId);
      if (doc) editor.commands.setContent(doc, { emitUpdate: false });
    };
    window.addEventListener(SYNC_APPLIED, on);
    return () => window.removeEventListener(SYNC_APPLIED, on);
  }, [editor, pageId]);

  if (!editor) return <div className="min-h-[50vh]" />;

  return (
    <div className="relative">
      <Toolbar editor={editor} />
      <FormatBubble editor={editor} />
      <EditorContent editor={editor} className="min-h-[55vh] pb-24 pt-2" />
    </div>
  );
}

/* ── Fixed toolbar: the blocks people reach for most ── */

function Btn({ on, active, icon: Icon, label, disabled }: { on: () => void; active?: boolean; icon: LucideIcon; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={on}
      className={cn(
        "flex h-8 min-w-8 items-center justify-center rounded-md px-1.5 text-parchment-dim transition hover:bg-gold/10 hover:text-parchment disabled:opacity-30",
        active && "bg-gold/15 text-gold-light",
      )}
    >
      <Icon size={16} />
    </button>
  );
}

const Sep = () => <span className="mx-1 h-5 w-px shrink-0 bg-parchment/10" />;

function Toolbar({ editor }: { editor: Editor }) {
  const c = () => editor.chain().focus();
  const inTable = editor.isActive("table");
  return (
    <div className="no-scrollbar sticky top-[var(--notes-toolbar-top,63px)] z-20 -mx-2 mb-2 flex items-center gap-0.5 overflow-x-auto bg-obsidian-700 px-1.5 py-1 md:top-[var(--notes-toolbar-top-md,58px)]">
      <Btn label="Heading 1" icon={Heading1} active={editor.isActive("heading", { level: 1 })} on={() => c().toggleHeading({ level: 1 }).run()} />
      <Btn label="Heading 2" icon={Heading2} active={editor.isActive("heading", { level: 2 })} on={() => c().toggleHeading({ level: 2 }).run()} />
      <Btn label="Heading 3" icon={Heading3} active={editor.isActive("heading", { level: 3 })} on={() => c().toggleHeading({ level: 3 }).run()} />
      <Sep />
      <Btn label="Bulleted list" icon={List} active={editor.isActive("bulletList")} on={() => c().toggleBulletList().run()} />
      <Btn label="Numbered list" icon={ListOrdered} active={editor.isActive("orderedList")} on={() => c().toggleOrderedList().run()} />
      <Btn label="To-do list" icon={ListChecks} active={editor.isActive("taskList")} on={() => c().toggleTaskList().run()} />
      <Btn
        label="Toggle"
        icon={ChevronRight}
        active={editor.isActive("details")}
        on={() => (editor.isActive("details") ? c().unsetDetails().run() : c().setDetails().updateAttributes("details", { open: true }).run())}
      />
      <Sep />
      <Btn label="Quote" icon={Quote} active={editor.isActive("blockquote")} on={() => c().toggleBlockquote().run()} />
      <Btn label="Callout" icon={Lightbulb} active={editor.isActive("callout")} on={() => (editor.isActive("callout") ? c().lift("callout").run() : c().setCallout("💡").run())} />
      <Btn label="Code block" icon={Code} active={editor.isActive("codeBlock")} on={() => c().toggleCodeBlock().run()} />
      <Btn label="Divider" icon={Minus} on={() => c().setHorizontalRule().run()} />
      <Btn label="Table" icon={Table2} active={inTable} on={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} disabled={inTable} />
      {inTable && (
        <span className="font-sans flex shrink-0 items-center gap-1 pl-1 text-[13px]">
          {(
            [
              ["+ Row", () => c().addRowAfter().run()],
              ["+ Col", () => c().addColumnAfter().run()],
              ["− Row", () => c().deleteRow().run()],
              ["− Col", () => c().deleteColumn().run()],
              ["Delete table", () => c().deleteTable().run()],
            ] as const
          ).map(([l, f]) => (
            <button key={l} onMouseDown={(e) => e.preventDefault()} onClick={f} className="rounded-md border border-parchment/20 px-1.5 py-1 text-parchment-dim hover:text-parchment">
              {l}
            </button>
          ))}
        </span>
      )}
      <span className="ml-auto flex shrink-0">
        <Btn label="Undo" icon={Undo2} disabled={!editor.can().undo()} on={() => c().undo().run()} />
        <Btn label="Redo" icon={Redo2} disabled={!editor.can().redo()} on={() => c().redo().run()} />
      </span>
    </div>
  );
}

/* ── Appears over selected text ── */

// Defined once: the menu re-registers itself whenever this function's identity changes.
const showBubble = ({ editor, from, to }: { editor: Editor; from: number; to: number }) => from !== to && !editor.isActive("codeBlock");

function FormatBubble({ editor }: { editor: Editor }) {
  const c = () => editor.chain().focus();
  const setLink = async () => {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = await askText("Link address", "Leave it empty to remove the link", prev ?? "https://");
    if (url === null) return;
    if (!url.trim() || url === "https://") return void c().extendMarkRange("link").unsetLink().run();
    c().extendMarkRange("link").setLink({ href: url.trim() }).run();
  };
  return (
    <BubbleMenu
      editor={editor}
      shouldShow={showBubble}
      className="glass flex items-center gap-0.5 p-1 border-parchment"
    >
      <Btn label="Bold (Ctrl+B)" icon={Bold} active={editor.isActive("bold")} on={() => c().toggleBold().run()} />
      <Btn label="Italic (Ctrl+I)" icon={Italic} active={editor.isActive("italic")} on={() => c().toggleItalic().run()} />
      <Btn label="Underline (Ctrl+U)" icon={Underline} active={editor.isActive("underline")} on={() => c().toggleUnderline().run()} />
      <Btn label="Strikethrough" icon={Strikethrough} active={editor.isActive("strike")} on={() => c().toggleStrike().run()} />
      <Btn label="Highlight" icon={Highlighter} active={editor.isActive("highlight")} on={() => c().toggleHighlight().run()} />
      <Btn label="Inline code" icon={Code} active={editor.isActive("code")} on={() => c().toggleCode().run()} />
      <Btn label="Link" icon={Link2} active={editor.isActive("link")} on={setLink} />
      <Sep />
      <Btn label="Heading 2" icon={Heading2} active={editor.isActive("heading", { level: 2 })} on={() => c().toggleHeading({ level: 2 }).run()} />
      <Btn label="Bulleted list" icon={List} active={editor.isActive("bulletList")} on={() => c().toggleBulletList().run()} />
    </BubbleMenu>
  );
}
