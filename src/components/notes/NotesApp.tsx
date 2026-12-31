"use client";

import type { JSONContent } from "@tiptap/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FilePlus2,
  FileText,
  FolderPlus,
  Inbox as InboxIcon,
  Link2,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  X,
  Scale,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { ask } from "@/components/ui/Feedback";
import { cn } from "@/lib/utils";
import { NoteEditor } from "./NoteEditor";
import { Inbox } from "./Inbox";
import { INBOX, useInbox } from "./jottings";
import { FiracDialog, type FiracResult } from "@/components/ai/FiracDialog";
import { firacToDoc, notesToDoc } from "@/lib/firac";
import { SYNC_APPLIED } from "@/lib/sync";
import type { PageRef } from "./extensions";
import { comboFromEvent, comboKeys, resolveBindings, type Bindings } from "./shortcuts";
import { Kbd, ShortcutCard, ShortcutsDialog } from "./ShortcutsUI";
import {
  COURSE_COLORS,
  COURSE_COLOR_CLASS,
  PAGE_ICONS,
  deleteDoc,
  docText,
  download,
  linksIn,
  nid,
  readDoc,
  seedNotes,
  toMarkdown,
  wordCount,
  writeDoc,
  trashIds,
  type Course,
  type PageMeta,
} from "./store";

const byOrder = (a: PageMeta, b: PageMeta) => a.order - b.order || a.createdAt - b.createdAt;

function ago(ts: number) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function NotesApp() {
  const [courses, setCourses, { hydrated: h1 }] = useLocalStorage<Course[]>("notes-courses", []);
  const [pages, setPages, { hydrated: h2 }] = useLocalStorage<PageMeta[]>("notes-pages", []);
  const [currentId, setCurrentId, { hydrated: h3 }] = useLocalStorage<string>("notes-current", "");
  const [query, setQuery] = useState("");
  const [drawer, setDrawer] = useState(false);
  const [switcher, setSwitcher] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [storageFull, setStorageFull] = useState(false);
  const [stats, setStats] = useState({ words: 0 });
  const [rev, setRev] = useState(0); // bumps when any doc is saved (backlinks, search)
  const [customKeys, setCustomKeys] = useLocalStorage<Bindings>("notes-shortcuts", {});
  const [keysOpen, setKeysOpen] = useLocalStorage<boolean>("notes-shortcuts-open", true);
  const [keysDialog, setKeysDialog] = useState(false);
  const [firacOpen, setFiracOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useLocalStorage<boolean>("notes-sidebar", true);
  const [focus, setFocus] = useState(false);
  const overlayOpen = useRef(false);
  overlayOpen.current = switcher || keysDialog || firacOpen || drawer;
  const bindings = useMemo(() => resolveBindings(customKeys), [customKeys]);
  const bindingsRef = useRef(bindings);
  bindingsRef.current = bindings;
  const getBindings = useCallback(() => bindingsRef.current, []);
  const ready = h1 && h2 && h3;
  const inInbox = currentId === INBOX;

  /* Jot, and old links to Commonplace, open the inbox */
  useEffect(() => {
    if (!ready) return;
    const read = () => {
      if (!["#notes-inbox", "#command-notes"].includes(window.location.hash)) return;
      setCurrentId(INBOX);
      setDrawer(false);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [ready, setCurrentId]);

  /* first visit: a welcome course and an example (after a moment, so a signed-in device
     can pull its existing notes first instead of adding sample ones on top) */
  useEffect(() => {
    if (!ready || courses.length || pages.length) return;
    const t = setTimeout(() => {
      try {
        if (localStorage.getItem("lifeos:notes-seeded")) return;
        if (JSON.parse(localStorage.getItem("lifeos:notes-pages") || "[]").length) return;
        localStorage.setItem("lifeos:notes-seeded", "1");
      } catch {
        return;
      }
      seed();
    }, 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, courses.length, pages.length]);
  const seed = () => {
    const s = seedNotes();
    Object.entries(s.docs).forEach(([id, d]) => writeDoc(id, d));
    setCourses(s.courses);
    setPages(s.pages);
    setCurrentId((id) => (id === INBOX ? id : s.pages[0].id));
  };

  const current = pages.find((p) => p.id === currentId) ?? null;
  const courseOf = useCallback((id: string) => courses.find((c) => c.id === id), [courses]);

  useEffect(() => {
    if (ready && !current && !inInbox && pages.length) setCurrentId([...pages].sort((a, b) => b.updatedAt - a.updatedAt)[0].id);
  }, [ready, current, inInbox, pages, setCurrentId]);

  useEffect(() => {
    if (current) setStats({ words: wordCount(readDoc(current.id)) });
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /* page-level shortcuts (jump, new page, search) — customisable */
  const pageKeys = useRef<{ newPage: () => void }>({ newPage: () => {} });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey || e.altKey) || keysDialog) return;
      const combo = comboFromEvent(e);
      if (!combo) return;
      const b = bindingsRef.current;
      if (combo === b.jump) {
        e.preventDefault();
        setSwitcher((s) => !s);
      } else if (combo === b.newPage) {
        e.preventDefault();
        pageKeys.current.newPage();
      } else if (combo === b.sidebar) {
        e.preventDefault();
        toggleSidebar();
      } else if (combo === b.focus) {
        e.preventDefault();
        setFocus((f) => !f);
      } else if (combo === b.search) {
        e.preventDefault();
        const box = document.querySelectorAll<HTMLInputElement>("#notes-search");
        const visible = [...box].find((el) => el.offsetParent !== null);
        if (visible) visible.focus();
        else {
          setDrawer(true);
          setTimeout(() => [...document.querySelectorAll<HTMLInputElement>("#notes-search")].find((el) => el.offsetParent)?.focus(), 250);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keysDialog, setDrawer]); // eslint-disable-line react-hooks/exhaustive-deps

  /* sidebar: slides away on wide screens, opens the drawer on narrow ones */
  const toggleSidebar = () => {
    if (window.matchMedia("(min-width: 1024px)").matches) setSidebarOpen((o) => !o);
    else setDrawer((d) => !d);
  };

  /* full-screen writing: covers the app, asks the browser for real full screen where it can,
     locks the page behind it, and leaves on Esc */
  useEffect(() => {
    if (!focus) return;
    const root = document.documentElement;
    const prevOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    root.dataset.notesFocus = ""; // lifts <main> above the masthead (globals.css)
    let askedBrowser = false;
    if (root.requestFullscreen && !document.fullscreenElement && window.matchMedia("(min-width: 768px)").matches) {
      root.requestFullscreen().then(() => (askedBrowser = true)).catch(() => {});
    }
    const onFs = () => {
      if (askedBrowser && !document.fullscreenElement) setFocus(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (overlayOpen.current) return; // Esc closes the open dialog first
      setFocus(false);
    };
    document.addEventListener("fullscreenchange", onFs);
    window.addEventListener("keydown", onEsc);
    return () => {
      root.style.overflow = prevOverflow;
      delete root.dataset.notesFocus;
      document.removeEventListener("fullscreenchange", onFs);
      window.removeEventListener("keydown", onEsc);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, [focus]);

  /* ── page & course actions ── */

  const open = useCallback(
    (id: string) => {
      setCurrentId(id);
      setDrawer(false);
      setQuery("");
      const p = pages.find((x) => x.id === id);
      if (p?.parentId) setExpanded((e) => ({ ...e, [p.parentId!]: true }));
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [pages, setCurrentId],
  );

  const patchPage = (id: string, patch: Partial<PageMeta>) => setPages((all) => all.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const newPage = (courseId: string, parentId: string | null = null, title = "", go = true) => {
    const siblings = pages.filter((p) => p.courseId === courseId && p.parentId === parentId);
    const page: PageMeta = {
      id: nid(),
      courseId,
      parentId,
      title,
      icon: "📄",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      order: siblings.length ? Math.max(...siblings.map((s) => s.order)) + 1 : 0,
    };
    writeDoc(page.id, { type: "doc", content: [{ type: "paragraph" }] });
    setPages((all) => [...all, page]);
    setCourses((all) => all.map((c) => (c.id === courseId ? { ...c, collapsed: false } : c)));
    if (parentId) setExpanded((e) => ({ ...e, [parentId]: true }));
    if (go) {
      open(page.id);
      setTimeout(() => document.getElementById("note-title")?.focus(), 60);
    }
    return page;
  };

  /* AI: turn a case PDF or text into a FIRAC page (or add it to this page) */
  const applyFirac = ({ firac, notes, source, dest }: FiracResult) => {
    const doc = firac ? firacToDoc(firac, source) : notes ? notesToDoc(notes, source) : null;
    if (!doc) return;
    setFiracOpen(false);
    if (dest === "append" && current) {
      const old = readDoc(current.id);
      const oldContent = (old?.content ?? []).filter((n, i, a) => !(a.length === 1 && n.type === "paragraph" && !n.content));
      writeDoc(current.id, { type: "doc", content: [...oldContent, ...(doc.content ?? [])] });
      patchPage(current.id, { updatedAt: Date.now() });
      window.dispatchEvent(new CustomEvent(SYNC_APPLIED, { detail: [`lifeos:notes-doc:${current.id}`] }));
      setRev((r) => r + 1);
      return;
    }
    const courseId = current?.courseId ?? courses[0]?.id ?? "";
    if (!courseId) return;
    const title = firac ? [firac.caseName, firac.year && `(${firac.year})`].filter(Boolean).join(" ") || "Case notes" : notes?.title || "Notes";
    const page = newPage(courseId, null, title, true);
    writeDoc(page.id, doc);
    patchPage(page.id, { icon: firac ? "⚖️" : "📝" });
    setRev((r) => r + 1);
  };

  /* inbox: a jotting becomes a page in the course; its first line is the title */
  const fileJotting = (text: string, courseId: string): string | null => {
    const [first, ...rest] = text.split("\n");
    const title = first.length > 80 ? `${first.slice(0, 77).trimEnd()}…` : first;
    const body = first.length > 80 ? text : rest.join("\n").trim();
    const page = newPage(courseId, null, title, false);
    const content = (body ? body.split("\n") : [""]).map((line) => ({ type: "paragraph", ...(line ? { content: [{ type: "text", text: line }] } : {}) }));
    if (writeDoc(page.id, { type: "doc", content })) return page.id;
    deleteDoc(page.id);
    setPages((all) => all.filter((p) => p.id !== page.id));
    return null;
  };

  const descendants = (id: string): string[] => {
    const kids = pages.filter((p) => p.parentId === id).map((p) => p.id);
    return kids.flatMap((k) => [k, ...descendants(k)]);
  };

  const deletePage = async (p: PageMeta) => {
    const ids = [p.id, ...descendants(p.id)];
    const kids = ids.length - 1;
    if (!(await ask(`Delete “${p.title || "Untitled"}”?`, `${kids ? `${kids === 1 ? "The page" : `The ${kids} pages`} inside it will go too. ` : ""}This can't be undone.`))) return;
    ids.forEach(deleteDoc);
    trashIds(ids);
    setPages((all) => all.filter((x) => !ids.includes(x.id)));
    if (ids.includes(currentId)) setCurrentId("");
  };

  const duplicatePage = (p: PageMeta) => {
    const copy = { ...p, id: nid(), title: `${p.title || "Untitled"} (copy)`, pinned: false, createdAt: Date.now(), updatedAt: Date.now(), order: p.order + 0.5 };
    writeDoc(copy.id, readDoc(p.id) ?? { type: "doc", content: [] });
    setPages((all) => [...all, copy]);
    open(copy.id);
  };

  const movePage = (p: PageMeta, courseId: string) => {
    const ids = [p.id, ...descendants(p.id)];
    setPages((all) => all.map((x) => (ids.includes(x.id) ? { ...x, courseId, parentId: x.id === p.id ? null : x.parentId } : x)));
  };

  const addCourse = () => {
    const name = prompt("Course name", "New course");
    if (!name?.trim()) return;
    const c: Course = { id: nid(), name: name.trim(), color: COURSE_COLORS[courses.length % COURSE_COLORS.length], createdAt: Date.now() };
    setCourses((all) => [...all, c]);
    newPage(c.id, null, "");
  };

  const deleteCourse = async (c: Course) => {
    const ids = pages.filter((p) => p.courseId === c.id).map((p) => p.id);
    if (!(await ask(`Delete the course “${c.name}”?`, `${ids.length ? `Its ${ids.length === 1 ? "page" : `${ids.length} pages`} will go too. ` : ""}This can't be undone.`))) return;
    ids.forEach(deleteDoc);
    trashIds([...ids, c.id]);
    setPages((all) => all.filter((p) => p.courseId !== c.id));
    setCourses((all) => all.filter((x) => x.id !== c.id));
  };

  pageKeys.current.newPage = () => {
    const cid = current?.courseId ?? courses[0]?.id;
    if (cid) newPage(cid);
    else addCourse();
  };

  const titleOf = useCallback((id: string) => pages.find((p) => p.id === id)?.title || "Untitled", [pages]);

  const exportPage = (p: PageMeta) => download(p.title || "Untitled", toMarkdown(p.title || "Untitled", readDoc(p.id), titleOf));
  const exportCourse = (c: Course) => {
    const list = pages.filter((p) => p.courseId === c.id).sort(byOrder);
    download(c.name, list.map((p) => toMarkdown(p.title || "Untitled", readDoc(p.id), titleOf)).join("\n---\n\n"));
  };

  /* refs handed to the editor for [[ links */
  const pageRefs = useCallback(
    (): PageRef[] =>
      [...pages]
        .filter((p) => p.id !== currentId)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((p) => ({ id: p.id, title: p.title, icon: p.icon, course: courseOf(p.courseId)?.name ?? "" })),
    [pages, currentId, courseOf],
  );
  const createFromLink = useCallback(
    (title: string): PageRef => {
      const p = newPage(current?.courseId ?? courses[0]?.id ?? "", null, title, false);
      return { id: p.id, title: p.title, icon: p.icon, course: courseOf(p.courseId)?.name ?? "" };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [current?.courseId, courses, pages],
  );

  const onSaved = useCallback(
    (doc: JSONContent, ok: boolean) => {
      setStorageFull(!ok);
      if (!currentId) return;
      patchPage(currentId, { updatedAt: Date.now() });
      setStats({ words: wordCount(doc) });
      setRev((r) => r + 1);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentId],
  );

  /* backlinks: pages whose text links here */
  const backlinks = useMemo(() => {
    if (!current) return [];
    return pages.filter((p) => p.id !== current.id && linksIn(readDoc(p.id)).has(current.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, pages.length, rev]);

  /* search across titles and text */
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return pages
      .map((p) => {
        const text = docText(readDoc(p.id));
        const i = text.toLowerCase().indexOf(q);
        const inTitle = (p.title || "Untitled").toLowerCase().includes(q);
        if (!inTitle && i < 0) return null;
        const snippet = i >= 0 ? (i > 30 ? "…" : "") + text.slice(Math.max(0, i - 30), i + 70).replace(/\s+/g, " ") : "";
        return { p, snippet, score: inTitle ? 0 : 1 };
      })
      .filter(Boolean)
      .sort((a, b) => a!.score - b!.score || b!.p.updatedAt - a!.p.updatedAt) as { p: PageMeta; snippet: string }[];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, pages, rev]);

  if (!ready) return <div className="min-h-[60vh]" />;

  const crumbs: PageMeta[] = [];
  for (let p = current; p?.parentId; ) {
    p = pages.find((x) => x.id === p!.parentId) ?? null;
    if (p) crumbs.unshift(p);
  }
  const subPages = current ? pages.filter((p) => p.parentId === current.id).sort(byOrder) : [];

  const sidebar = (
    <Sidebar
      courses={courses}
      pages={pages}
      currentId={currentId}
      query={query}
      setQuery={setQuery}
      results={results}
      expanded={expanded}
      setExpanded={setExpanded}
      open={open}
      newPage={newPage}
      addCourse={addCourse}
      renameCourse={(c) => {
        const name = prompt("Rename course", c.name);
        if (name?.trim()) setCourses((all) => all.map((x) => (x.id === c.id ? { ...x, name: name.trim() } : x)));
      }}
      recolorCourse={(c) =>
        setCourses((all) => all.map((x) => (x.id === c.id ? { ...x, color: COURSE_COLORS[(COURSE_COLORS.indexOf(x.color as never) + 1) % COURSE_COLORS.length] } : x)))
      }
      toggleCourse={(c) => setCourses((all) => all.map((x) => (x.id === c.id ? { ...x, collapsed: !x.collapsed } : x)))}
      deleteCourse={deleteCourse}
      exportCourse={exportCourse}
      openSwitcher={() => setSwitcher(true)}
      shortcuts={<ShortcutCard bindings={bindings} open={keysOpen} setOpen={setKeysOpen} customise={() => setKeysDialog(true)} />}
    />
  );

  return (
    <div
      className={cn(
        "grid gap-y-6 transition-[grid-template-columns,column-gap] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
        sidebarOpen ? "gap-x-6 lg:grid-cols-[290px_minmax(0,1fr)]" : "gap-x-0 lg:grid-cols-[0px_minmax(0,1fr)]",
      )}
    >
      {/* desktop sidebar: slides off to the left and back */}
      <aside className="hidden min-w-0 overflow-x-clip lg:block" aria-hidden={!sidebarOpen} inert={!sidebarOpen}>
        <div
          className={cn(
            "no-scrollbar sticky top-[80px] max-h-[calc(100vh-100px)] w-[290px] overflow-y-auto transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
            sidebarOpen ? "translate-x-0 opacity-100" : "-translate-x-6 opacity-0",
          )}
        >
          {sidebar}
        </div>
      </aside>

      {/* mobile drawer */}
      <AnimatePresence>
        {drawer && (
          <motion.div className="fixed inset-0 z-[80] bg-black/60 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)}>
            <motion.div
              className="h-full w-[85vw] max-w-sm overflow-y-auto bg-obsidian-950 p-4"
              initial={{ x: -40 }}
              animate={{ x: 0 }}
              exit={{ x: -40 }}
              onClick={(e) => e.stopPropagation()}
            >
              {sidebar}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <section
        className={cn("min-w-0", focus && "fixed inset-0 z-[75] overflow-y-auto overscroll-contain bg-obsidian px-4 pb-24 sm:px-8")}
        style={focus ? ({ "--notes-toolbar-top": "52px", "--notes-toolbar-top-md": "52px" } as React.CSSProperties) : undefined}
        data-lenis-prevent={focus ? "" : undefined}
      >
        <div
          className={cn(
            "mb-3 flex items-center gap-2 text-xs text-parchment-muted",
            focus && "sticky top-0 z-30 -mx-4 border-b border-parchment/10 bg-obsidian px-4 py-2.5 sm:-mx-8 sm:px-8",
          )}
        >
          {!focus && (
            <>
              <button className="icon-btn lg:hidden" onClick={() => setDrawer(true)} aria-label="Courses and pages">
                <PanelLeft size={16} />
              </button>
              <button
                className="icon-btn hidden lg:inline-flex"
                onClick={() => setSidebarOpen((o) => !o)}
                aria-label={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
                aria-expanded={sidebarOpen}
                title={`${sidebarOpen ? "Hide" : "Show"} sidebar (${comboKeys(bindings.sidebar).join(" ")})`}
              >
                {sidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
              </button>
            </>
          )}
          {current && (
            <nav className="flex min-w-0 flex-wrap items-center gap-1" aria-label="Breadcrumb">
              <span className="flex items-center gap-1.5">
                <span className={cn("h-2 w-2 rounded-full", COURSE_COLOR_CLASS[courseOf(current.courseId)?.color ?? "gold"])} />
                {courseOf(current.courseId)?.name}
              </span>
              {crumbs.map((c) => (
                <span key={c.id} className="flex items-center gap-1">
                  <ChevronRight size={12} />
                  <button className="hover:text-parchment" onClick={() => open(c.id)}>
                    {c.icon} {c.title || "Untitled"}
                  </button>
                </span>
              ))}
            </nav>
          )}
          <button className="ml-auto flex items-center gap-1.5 border border-parchment/20 px-2.5 py-1 hover:text-parchment" onClick={() => setSwitcher(true)}>
            <Search size={12} /> Jump to page{" "}
            <span className="hidden sm:inline">
              <Kbd combo={bindings.jump} />
            </span>
          </button>
          {current && (
            <button
              className="flex items-center gap-1.5 border border-parchment/20 px-2.5 py-1 hover:text-parchment"
              onClick={() => setFocus((f) => !f)}
              aria-pressed={focus}
              title={`${focus ? "Leave full screen (Esc)" : "Full-screen writing"} · ${comboKeys(bindings.focus).join(" ")}`}
            >
              {focus ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
              <span className="hidden sm:inline">{focus ? "Exit" : "Full screen"}</span>
            </button>
          )}
        </div>

        {inInbox ? (
          <Inbox courses={courses} file={fileJotting} open={open} />
        ) : !current ? (
          <div className="glass flex min-h-[50vh] flex-col items-center justify-center gap-4 p-10 text-center">
            <FileText size={28} className="text-parchment-muted" />
            <p className="font-serif text-xl italic text-parchment-dim">{courses.length ? "Pick a page, or start a new one." : "Start with a course — one for each subject."}</p>
            <button className="btn-gold" onClick={() => (courses.length ? newPage(courses[0].id) : addCourse())}>
              <Plus size={15} /> {courses.length ? "New page" : "New course"}
            </button>
          </div>
        ) : (
          <motion.article key={current.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className={cn("glass px-5 py-6 sm:px-10 sm:py-8", focus && "mx-auto max-w-3xl border-transparent bg-transparent shadow-none")}>
            <PageHeader
              page={current}
              words={stats.words}
              onTitle={(title) => patchPage(current.id, { title, updatedAt: Date.now() })}
              onIcon={(icon) => patchPage(current.id, { icon })}
              actions={{
                pin: () => patchPage(current.id, { pinned: !current.pinned }),
                sub: () => newPage(current.courseId, current.id),
                dup: () => duplicatePage(current),
                exp: () => exportPage(current),
                del: () => deletePage(current),
                move: (cid: string) => movePage(current, cid),
                firac: () => setFiracOpen(true),
              }}
              courses={courses}
            />
            {storageFull && (
              <p className="mb-3 px-3 py-2 text-sm text-oxblood-500 bg-obsidian-700/70">
                This device&apos;s storage is full, so the latest changes weren&apos;t saved. Export or delete some pages, then keep typing.
              </p>
            )}
            <NoteEditor key={current.id} pageId={current.id} pages={pageRefs} createPage={createFromLink} openPage={open} onSaved={onSaved} bindings={getBindings} />

            {(subPages.length > 0 || backlinks.length > 0) && (
              <footer className="mt-4 grid gap-4 border-t border-parchment/20 pt-5 sm:grid-cols-2">
                {subPages.length > 0 && (
                  <div>
                    <p className="eyebrow mb-2">Sub-pages</p>
                    {subPages.map((p) => (
                      <button key={p.id} onClick={() => open(p.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-parchment-dim hover:bg-gold/5 hover:text-parchment">
                        <span>{p.icon}</span> <span className="truncate">{p.title || "Untitled"}</span>
                      </button>
                    ))}
                  </div>
                )}
                {backlinks.length > 0 && (
                  <div>
                    <p className="eyebrow mb-2 flex items-center gap-1.5">
                      <Link2 size={11} /> Linked from
                    </p>
                    {backlinks.map((p) => (
                      <button key={p.id} onClick={() => open(p.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-parchment-dim hover:bg-gold/5 hover:text-parchment">
                        <span>{p.icon}</span> <span className="truncate">{p.title || "Untitled"}</span>
                        <span className="font-sans ml-auto text-[13px] text-parchment-muted">{courseOf(p.courseId)?.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </footer>
            )}
          </motion.article>
        )}
      </section>

      {firacOpen && <FiracDialog mode="notes" pageText={current ? docText(readDoc(current.id)) : ""} onResult={applyFirac} onClose={() => setFiracOpen(false)} />}
      <ShortcutsDialog open={keysDialog} onClose={() => setKeysDialog(false)} custom={customKeys} setCustom={setCustomKeys} bindings={bindings} />
      <Switcher open={switcher} onClose={() => setSwitcher(false)} pages={pages} courseOf={courseOf} go={open} create={(t) => newPage(current?.courseId ?? courses[0]?.id, null, t)} canCreate={courses.length > 0} />
    </div>
  );
}

/* ── Sidebar ── */

interface SidebarProps {
  courses: Course[];
  pages: PageMeta[];
  currentId: string;
  query: string;
  setQuery: (q: string) => void;
  results: { p: PageMeta; snippet: string }[];
  expanded: Record<string, boolean>;
  setExpanded: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  open: (id: string) => void;
  newPage: (courseId: string, parentId?: string | null) => void;
  addCourse: () => void;
  renameCourse: (c: Course) => void;
  recolorCourse: (c: Course) => void;
  toggleCourse: (c: Course) => void;
  deleteCourse: (c: Course) => void;
  exportCourse: (c: Course) => void;
  openSwitcher: () => void;
  shortcuts: React.ReactNode;
}

function Sidebar(s: SidebarProps) {
  const pinned = s.pages.filter((p) => p.pinned);
  const tree = (courseId: string, parentId: string | null, depth: number): React.ReactNode =>
    s.pages
      .filter((p) => p.courseId === courseId && p.parentId === parentId)
      .sort(byOrder)
      .map((p) => {
        const kids = s.pages.some((x) => x.parentId === p.id);
        const isOpen = s.expanded[p.id];
        return (
          <div key={p.id}>
            <div
              className={cn(
                "group flex items-center gap-1 rounded-lg pr-1 text-sm transition",
                p.id === s.currentId ? "bg-gold/15 text-parchment" : "text-parchment-dim hover:bg-parchment/[0.05] hover:text-parchment",
              )}
              style={{ paddingLeft: 6 + depth * 14 }}
            >
              <button
                className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded text-parchment-muted hover:text-parchment", !kids && "invisible")}
                onClick={() => s.setExpanded((e) => ({ ...e, [p.id]: !e[p.id] }))}
                aria-label={isOpen ? "Collapse" : "Expand"}
              >
                {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </button>
              <button className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left" onClick={() => s.open(p.id)}>
                <span className="shrink-0">{p.icon}</span>
                <span className="truncate">{p.title || "Untitled"}</span>
              </button>
              <button
                className="icon-btn h-6 w-6 shrink-0 transition focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0"
                title="Add a sub-page"
                aria-label={`Add sub-page to ${p.title || "Untitled"}`}
                onClick={() => s.newPage(p.courseId, p.id)}
              >
                <Plus size={12} />
              </button>
            </div>
            {kids && isOpen && tree(courseId, p.id, depth + 1)}
          </div>
        );
      });

  const { items: jottings } = useInbox();

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-parchment-muted" />
        <input id="notes-search" className="input pl-9 pr-8" placeholder="Search notes" value={s.query} onChange={(e) => s.setQuery(e.target.value)} aria-label="Search notes" />
        {s.query && (
          <button className="absolute right-2 top-1/2 -translate-y-1/2 text-parchment-muted hover:text-parchment" onClick={() => s.setQuery("")} aria-label="Clear search">
            <X size={14} />
          </button>
        )}
      </div>

      {s.query ? (
        <div>
          <p className="eyebrow mb-2 px-1">
            {s.results.length} result{s.results.length === 1 ? "" : "s"}
          </p>
          {s.results.map(({ p, snippet }) => (
            <button key={p.id} onClick={() => s.open(p.id)} className="mb-1 w-full rounded-lg px-2 py-2 text-left hover:bg-gold/5">
              <span className="flex items-center gap-2 text-sm">
                {p.icon} <span className="truncate">{p.title || "Untitled"}</span>
              </span>
              {snippet && <span className="font-sans mt-0.5 line-clamp-2 block text-[13px] text-parchment-muted">{snippet}</span>}
            </button>
          ))}
        </div>
      ) : (
        <>
          <button
            onClick={() => s.open(INBOX)}
            aria-current={s.currentId === INBOX ? "page" : undefined}
            className={cn("flex w-full items-center gap-2 px-2 py-2 text-left font-sans text-[15px] font-semibold", s.currentId === INBOX ? "bg-gold/15 text-parchment" : "text-parchment-dim hover:bg-parchment/[0.05] hover:text-parchment")}
          >
            <InboxIcon size={15} /> <span className="flex-1">Inbox</span>
            {jottings.length > 0 && <span className="tabular">{jottings.length}</span>}
          </button>
          {(
            <div>
              <p className="eyebrow mb-1 px-1">Pinned</p>
              {s.shortcuts}
              {pinned.map((p) => (
                <button
                  key={p.id}
                  onClick={() => s.open(p.id)}
                  className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm", p.id === s.currentId ? "bg-gold/15 text-parchment" : "text-parchment-dim hover:bg-parchment/[0.05]")}
                >
                  <span>{p.icon}</span> <span className="truncate">{p.title || "Untitled"}</span>
                </button>
              ))}
            </div>
          )}

          <div>
            <div className="mb-1 flex items-center justify-between px-1">
              <p className="eyebrow">Courses</p>
              <button className="icon-btn h-7 w-7" onClick={s.addCourse} title="New course" aria-label="New course">
                <FolderPlus size={14} />
              </button>
            </div>
            {s.courses.map((c) => {
              const count = s.pages.filter((p) => p.courseId === c.id).length;
              return (
                <div key={c.id} className="mb-1.5">
                  <div className="group flex items-center gap-1 rounded-lg px-1 py-1 hover:bg-parchment/[0.05]">
                    <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => s.toggleCourse(c)} aria-expanded={!c.collapsed}>
                      {c.collapsed ? <ChevronRight size={13} className="text-parchment-muted" /> : <ChevronDown size={13} className="text-parchment-muted" />}
                      <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", COURSE_COLOR_CLASS[c.color])} />
                      <span className="truncate font-display text-[15px]">{c.name}</span>
                      <span className="font-sans text-[13px] text-parchment-muted">{count}</span>
                    </button>
                    <button className="icon-btn h-6 w-6 opacity-60 group-hover:opacity-100" onClick={() => s.newPage(c.id)} title="New page" aria-label={`New page in ${c.name}`}>
                      <FilePlus2 size={13} />
                    </button>
                    <Menu
                      label={`${c.name} options`}
                      items={[
                        ["Rename", Pencil, () => s.renameCourse(c)],
                        ["Change colour", ArrowUpRight, () => s.recolorCourse(c)],
                        ["Export as Markdown", Download, () => s.exportCourse(c)],
                        ["Delete course", Trash2, () => s.deleteCourse(c), true],
                      ]}
                    />
                  </div>
                  {!c.collapsed && (
                    <div className="ml-2 border-l border-parchment/20 pl-1">
                      {count ? (
                        tree(c.id, null, 0)
                      ) : (
                        <button className="font-sans px-3 py-1.5 text-xs text-parchment-muted hover:text-gold-light" onClick={() => s.newPage(c.id)}>
                          + Add a page
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            <button onClick={s.addCourse} className="mt-1 flex w-full items-center gap-2 rounded-lg border border-dashed border-parchment/[0.14] px-3 py-2 text-sm text-parchment-muted hover:border-gold/40 hover:text-parchment">
              <Plus size={14} /> New course
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/* ── Little dropdown menu ── */

type MenuEntry = [string, React.ComponentType<{ size?: number }>, () => void, boolean?];

function Menu({ items, label, icon }: { items: MenuEntry[]; label: string; icon?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button className="icon-btn h-6 w-6" onClick={() => setOpen((o) => !o)} aria-label={label} aria-expanded={open}>
        {icon ?? <MoreHorizontal size={14} />}
      </button>
      {open && (
        <div className="glass absolute right-0 z-40 mt-1 w-52 p-1 border-parchment" role="menu">
          {items.map(([text, Icon, fn, danger]) => (
            <button
              key={text}
              role="menuitem"
              onClick={() => {
                setOpen(false);
                fn();
              }}
              className={cn("flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-gold/10", danger ? "text-oxblood-500" : "text-parchment-dim")}
            >
              <Icon size={14} /> {text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Page header: icon, title, details, actions ── */

function PageHeader({
  page,
  words,
  onTitle,
  onIcon,
  actions,
  courses,
}: {
  page: PageMeta;
  words: number;
  onTitle: (t: string) => void;
  onIcon: (i: string) => void;
  actions: { pin: () => void; sub: () => void; dup: () => void; exp: () => void; del: () => void; move: (cid: string) => void; firac: () => void };
  courses: Course[];
}) {
  const [picker, setPicker] = useState(false);
  const [moving, setMoving] = useState(false);
  const title = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = title.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = el.scrollHeight + "px";
    }
  }, [page.title]);

  return (
    <header className="mb-4">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div className="relative">
          <button className="rounded-xl p-1 text-5xl leading-none transition hover:bg-gold/10" onClick={() => setPicker((p) => !p)} title="Change icon" aria-label="Change page icon">
            {page.icon}
          </button>
          {picker && (
            <div className="glass absolute left-0 top-full z-30 mt-1 grid w-64 grid-cols-5 gap-1 p-2 border-parchment">
              {PAGE_ICONS.map((i) => (
                <button
                  key={i}
                  className="rounded-md p-1.5 text-2xl hover:bg-gold/10"
                  onClick={() => {
                    onIcon(i);
                    setPicker(false);
                  }}
                >
                  {i}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button className="font-sans btn-ghost py-1 text-xs" onClick={actions.firac} title="Make notes from a PDF or text: FIRAC, summary or your own prompt">
            <Sparkles size={13} /> Make notes
          </button>
          <button className={cn("icon-btn", page.pinned && "text-gold")} onClick={actions.pin} title={page.pinned ? "Unpin" : "Pin to top"} aria-label={page.pinned ? "Unpin page" : "Pin page"}>
            {page.pinned ? <PinOff size={16} /> : <Pin size={16} />}
          </button>
          <Menu
            label="Page options"
            items={[
              ["Add sub-page", FilePlus2, actions.sub],
              ["Duplicate", Copy, actions.dup],
              ["Move to course…", ArrowUpRight, () => setMoving(true)],
              ["Export as Markdown", Download, actions.exp],
              ["Delete page", Trash2, actions.del, true],
            ]}
          />
        </div>
      </div>
      <textarea
        id="note-title"
        ref={title}
        rows={1}
        value={page.title}
        placeholder="Untitled"
        onChange={(e) => onTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            (document.querySelector(".notes-prose") as HTMLElement | null)?.focus();
          }
        }}
        className="w-full resize-none overflow-hidden bg-transparent font-headline text-4xl leading-tight text-parchment placeholder:text-parchment-muted/50 focus:outline-none md:text-5xl"
        aria-label="Page title"
      />
      <p className="font-sans mt-2 text-[13px] text-parchment-muted">
        Edited {ago(page.updatedAt)} · {words} word{words === 1 ? "" : "s"}
      </p>
      {moving && (
        <div className="mt-3 flex flex-wrap items-center gap-2 p-2 text-sm bg-obsidian-700/70">
          <span className="text-parchment-muted">Move to</span>
          {courses
            .filter((c) => c.id !== page.courseId)
            .map((c) => (
              <button
                key={c.id}
                className="chip border-parchment/[0.14] px-2.5 py-1 hover:text-gold-light"
                onClick={() => {
                  actions.move(c.id);
                  setMoving(false);
                }}
              >
                <span className={cn("mr-1.5 inline-block h-2 w-2 rounded-full", COURSE_COLOR_CLASS[c.color])} />
                {c.name}
              </button>
            ))}
          <button className="font-sans ml-auto text-xs text-parchment-muted hover:text-parchment" onClick={() => setMoving(false)}>
            Cancel
          </button>
        </div>
      )}
    </header>
  );
}

/* ── Ctrl/⌘+K page switcher ── */

function Switcher({
  open,
  onClose,
  pages,
  courseOf,
  go,
  create,
  canCreate,
}: {
  open: boolean;
  onClose: () => void;
  pages: PageMeta[];
  courseOf: (id: string) => Course | undefined;
  go: (id: string) => void;
  create: (title: string) => void;
  canCreate: boolean;
}) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    // clear on close, so a fast typist never lands in old text
    if (!open) {
      setQ("");
      setI(0);
    }
  }, [open]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return [...pages]
      .filter((p) => !s || (p.title || "Untitled").toLowerCase().includes(s) || (courseOf(p.courseId)?.name ?? "").toLowerCase().includes(s))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 12);
  }, [q, pages, courseOf]);
  const total = list.length + (q.trim() && canCreate ? 1 : 0);
  const pick = (n: number) => {
    if (n < list.length) go(list[n].id);
    else if (q.trim()) create(q.trim());
    onClose();
  };
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] flex items-start justify-center bg-black/60 p-4 pt-[15vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            role="dialog"
            aria-label="Jump to page"
            className="glass w-full max-w-lg p-2 border-parchment"
            initial={{ y: -10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -10, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-parchment-muted" />
              <input
                autoFocus
                className="input border-0 bg-transparent pl-9 text-base"
                placeholder="Jump to a page or create one…"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setI(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") onClose();
                  if (e.key === "ArrowDown") (e.preventDefault(), setI((x) => (x + 1) % Math.max(total, 1)));
                  if (e.key === "ArrowUp") (e.preventDefault(), setI((x) => (x + Math.max(total, 1) - 1) % Math.max(total, 1)));
                  if (e.key === "Enter" && total) pick(i);
                }}
              />
            </div>
            <div className="gold-rule my-1" />
            <div className="max-h-[50vh] overflow-y-auto">
              {list.map((p, n) => (
                <button
                  key={p.id}
                  onMouseEnter={() => setI(n)}
                  onClick={() => pick(n)}
                  className={cn("flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm", n === i ? "bg-gold/15 text-parchment" : "text-parchment-dim")}
                >
                  <span>{p.icon}</span>
                  <span className="truncate">{p.title || "Untitled"}</span>
                  <span className="font-sans ml-auto shrink-0 text-[13px] text-parchment-muted">{courseOf(p.courseId)?.name}</span>
                </button>
              ))}
              {q.trim() && canCreate && (
                <button
                  onMouseEnter={() => setI(list.length)}
                  onClick={() => pick(list.length)}
                  className={cn("flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm", i === list.length ? "bg-gold/15 text-parchment" : "text-parchment-dim")}
                >
                  <Plus size={14} /> New page “{q.trim()}”
                </button>
              )}
              {!total && <p className="px-3 py-3 text-sm text-parchment-muted">No pages yet.</p>}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
