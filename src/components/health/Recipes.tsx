"use client";

import { ArrowLeft, Check, ChefHat, Clock, ExternalLink, ImagePlus, Link2, Loader2, Minus, Pencil, Plus, Search, Settings2, Sparkles, Trash2, Type, Users, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { KeyBox } from "@/components/ai/KeyBox";
import { Empty } from "@/components/ui/Empty";
import { Panel } from "@/components/ui/Panel";
import { Segmented } from "@/components/ui/Segmented";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { AiError, geminiModels, loadGeminiCfg, saveGeminiCfg, useAiConfig } from "@/lib/ai";
import {
  closedSite, emptyDraft, estimateNutrition, formatAmount, isVideo, lineOf, makePhoto, MAX_FILES, parseAmount, partKcal, perServing, photoKey, readRecipe, readUrl, siteName, TAGS,
  type Draft, type Recipe, type Source,
} from "@/lib/recipes";
import { cn, uid } from "@/lib/utils";

type View = { at: "list" } | { at: "add" } | { at: "draft"; draft: Draft; photo: string | null; read: boolean } | { at: "page"; id: string } | { at: "edit"; id: string };

export function Recipes() {
  const [recipes, setRecipes, { hydrated }] = useLocalStorage<Recipe[]>("recipes", []);
  const [view, setView] = useState<View>({ at: "list" });
  const [notice, setNotice] = useState("");
  const top = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  // Each step replaces the last one, so start it from its top.
  useEffect(() => {
    if (moved.current) top.current?.scrollIntoView({ block: "start", behavior: "instant" });
    moved.current = true;
  }, [view]);
  const go = (v: View) => {
    setNotice("");
    setView(v);
  };

  const savePhoto = (id: string, photo: string | null) => {
    const k = `lifeos:${photoKey(id)}`;
    try {
      if (photo) localStorage.setItem(k, JSON.stringify(photo));
      else localStorage.removeItem(k);
    } catch {
      setNotice("The recipe is saved, but this device's storage is too full for its picture.");
    }
  };

  const current = view.at === "page" || view.at === "edit" ? recipes.find((r) => r.id === view.id) : undefined;

  const body = () => {
    if (view.at === "add")
      return <AddRecipe onClose={() => go({ at: "list" })} onDraft={(draft, photo, read) => go({ at: "draft", draft, photo, read })} />;
    if (view.at === "draft")
      return (
        <RecipeForm
          eyebrow={view.read ? "Check before saving" : "New recipe"}
          start={view.draft}
          photo={view.photo}
          read={view.read}
          cancel="Discard"
          onCancel={() => go({ at: "list" })}
          onSave={(d, photo) => {
            const id = uid();
            go({ at: "page", id });
            setRecipes((all) => [{ ...d, id, added: new Date().toISOString() }, ...all]);
            if (photo) savePhoto(id, photo);
          }}
        />
      );
    if (view.at === "edit" && current)
      return (
        <EditRecipe
          r={current}
          onCancel={() => go({ at: "page", id: current.id })}
          onSave={(d, photo, photoChanged) => {
            go({ at: "page", id: current.id });
            setRecipes((all) => all.map((r) => (r.id === current.id ? { ...d, id: r.id, added: r.added } : r)));
            if (photoChanged) savePhoto(current.id, photo);
          }}
        />
      );
    if (view.at === "page" && current)
      return (
        <RecipePage
          key={current.id}
          r={current}
          onBack={() => go({ at: "list" })}
          onCounted={(c) => setRecipes((all) => all.map((r) => (r.id === current.id ? { ...r, ...c } : r)))}
          onEdit={() => go({ at: "edit", id: current.id })}
          onDelete={() => {
            go({ at: "list" });
            savePhoto(current.id, null);
            setRecipes((all) => all.filter((r) => r.id !== current.id));
          }}
        />
      );
    return hydrated ? <RecipeList recipes={recipes} onAdd={() => go({ at: "add" })} onOpen={(id) => go({ at: "page", id })} /> : <div className="h-64" />;
  };

  return (
    <div ref={top} className="scroll-mt-28">
      {notice && <p role="status" className="mb-4 border-l-2 border-gold pl-3 text-[15px] text-parchment-dim">{notice}</p>}
      {/* a new view is a new element, so its fields never carry over */}
      <div key={view.at}>{body()}</div>
    </div>
  );
}

/* ───────────────────────── list ───────────────────────── */

function Photo({ r, className }: { r: Pick<Recipe, "id" | "img" | "title">; className?: string }) {
  const [saved] = useLocalStorage<string>(photoKey(r.id), "");
  const [broken, setBroken] = useState(false);
  const src = saved || (broken ? "" : r.img);
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} className={cn("w-full object-cover", className)} />;
  return (
    <div aria-hidden className={cn("flex w-full items-end border border-parchment/25 bg-obsidian-950/50 p-3", className)}>
      <span className="font-display text-[44px] font-extrabold uppercase leading-none text-gold">{[...r.title][0]}</span>
    </div>
  );
}

const minutes = (r: Pick<Recipe, "prep" | "cook">) => (r.prep ?? 0) + (r.cook ?? 0);

function RecipeList({ recipes, onAdd, onOpen }: { recipes: Recipe[]; onAdd: () => void; onOpen: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("");
  const tags = TAGS.filter((t) => recipes.some((r) => r.tags.includes(t)));
  const on = tags.includes(tag) ? tag : "";
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = recipes.filter((r) => {
    if (on && !r.tags.includes(on)) return false;
    const text = [r.title, r.by ?? "", ...r.tags, ...r.parts.flatMap((p) => p.items.map((i) => i.name))].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });

  return (
    <Panel
      eyebrow={`${recipes.length} saved`}
      icon={ChefHat}
      action={
        <button className="btn-gold" onClick={onAdd}>
          <Plus size={15} /> Add
        </button>
      }
    >
      {recipes.length === 0 ? (
        <Empty>No recipes yet. Add a reel you saved, screenshots of its caption, a link, or your own words.</Empty>
      ) : (
        <>
          <div className="relative">
            <Search size={16} className="absolute left-0.5 top-3 text-parchment-muted" />
            <input type="search" className="input !pl-7" placeholder="Search by name or ingredient" aria-label="Search recipes" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {tags.length > 0 && (
            <div className="no-scrollbar mt-3 flex gap-5 overflow-x-auto whitespace-nowrap font-sans text-[14.5px] font-semibold">
              {["", ...tags].map((t) => (
                <button key={t} aria-pressed={t === on} onClick={() => setTag(t)} className={cn("border-b-2 py-1", t === on ? "border-gold" : "border-transparent text-parchment-muted hover:text-parchment")}>
                  {t || "All"}
                </button>
              ))}
            </div>
          )}
          {shown.length === 0 ? (
            <p className="mt-6 text-[16px] italic text-parchment-muted">Nothing matches. Try another word{on ? ", or choose All" : ""}.</p>
          ) : (
            <ul className="mt-5 grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
              {shown.map((r) => {
                const per = perServing(r);
                const facts = [minutes(r) ? `${minutes(r)} min` : "", per?.protein && r.serves ? `${per.protein} g protein` : ""].filter(Boolean).join(", ");
                return (
                  <li key={r.id} className="min-w-0">
                    <button className="group block w-full text-left" onClick={() => onOpen(r.id)}>
                      <Photo r={r} className="aspect-[4/3]" />
                      <h3 className="mt-2.5 break-words font-display text-[19px] font-bold leading-[1.12] tracking-[-0.01em] group-hover:text-gold">{r.title}</h3>
                      {facts && <p className="mt-1 text-[14px] text-parchment-muted">{facts}</p>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </Panel>
  );
}

/* ───────────────────────── add ───────────────────────── */

function AddRecipe({ onDraft, onClose }: { onDraft: (d: Draft, photo: string | null, read: boolean) => void; onClose: () => void }) {
  const { gemini, ready } = useAiConfig();
  const [how, setHow] = useState<"reel" | "link" | "text">("reel");
  const [files, setFiles] = useState<File[]>([]);
  const [link, setLink] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [keys, setKeys] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);

  const url = readUrl(link);
  const closed = url && closedSite(url);
  const ok = how === "reel" ? files.length > 0 : how === "link" ? !!url && !closed : text.trim().length > 10;

  const choose = (picked: File[]) => {
    const all = [...files, ...picked];
    setError(all.length > MAX_FILES ? `Up to ${MAX_FILES} files at a time. I kept the first ${MAX_FILES}.` : "");
    setFiles(all.slice(0, MAX_FILES));
  };

  const run = async () => {
    if (!gemini || !ok || busy) return;
    setBusy(true);
    setError("");
    try {
      const src: Source = how === "reel" ? { files } : how === "link" ? { link: url! } : { text };
      const { draft, photo } = await readRecipe(gemini.key, src);
      // Without a clear shot of the dish, a video still beats a blank card; a screenshot of a caption doesn't.
      const shot = how === "reel" ? (photo && files[photo.file] ? { f: files[photo.file], at: photo.second } : { f: files.find(isVideo), at: 1 }) : null;
      const still = shot?.f ? await makePhoto(shot.f, shot.at) : null;
      if (!gone.current) onDraft(how === "reel" && url ? { ...draft, url } : draft, still, true);
    } catch (e) {
      if (gone.current) return;
      setError(e instanceof AiError || e instanceof Error ? e.message : "That didn't work. Try again.");
      if (e instanceof AiError && e.kind === "key") setKeys(true);
      setBusy(false);
    }
  };

  if (!ready) return <div className="h-64" />;
  return (
    <div className="mx-auto max-w-2xl">
      <Panel eyebrow="New recipe" title="Where is it from?" action={<button className="btn-ghost" onClick={onClose}>Cancel</button>}>
        {!gemini || keys ? (
          <KeyBox
            intro="Reading recipes uses Google Gemini, which can watch videos and read screenshots. It runs on your own free key, kept in this browser and synced to your other devices with Pro."
            steps={["Open the Google AI Studio link below and sign in with a Google account.", 'Click "Create API key" and copy it.', "Paste it here."]}
            link={{ href: "https://aistudio.google.com/apikey", label: "aistudio.google.com/apikey" }}
            test={(key) => geminiModels(key, true)}
            onSave={(key) => {
              saveGeminiCfg({ key });
              setKeys(false);
              setError("");
            }}
          />
        ) : (
          <fieldset disabled={busy} className="min-w-0">
            <div className="flex items-center justify-between gap-3">
              <Segmented
                value={how}
                onChange={(v) => {
                  setHow(v);
                  setError("");
                }}
                options={[
                  { value: "reel", label: <span className="flex items-center gap-1.5"><ImagePlus size={14} /> Reel</span> },
                  { value: "link", label: <span className="flex items-center gap-1.5"><Link2 size={14} /> Link</span> },
                  { value: "text", label: <span className="flex items-center gap-1.5"><Type size={14} /> Text</span> },
                ]}
              />
              <button className="icon-btn" aria-label="Gemini key settings" onClick={() => setKeys(true)}>
                <Settings2 size={16} />
              </button>
            </div>

            {how === "reel" && (
              <div className="mt-5 space-y-5">
                <input
                  ref={pick}
                  type="file"
                  multiple
                  accept="video/*,image/*"
                  aria-label="Reel or screenshots"
                  className="hidden"
                  onChange={(e) => {
                    choose([...(e.target.files ?? [])]);
                    e.target.value = "";
                  }}
                />
                <button className="flex w-full flex-col items-start gap-1 border-[1.5px] border-dashed border-parchment/50 px-4 py-6 text-left transition-colors hover:border-gold" onClick={() => pick.current?.click()}>
                  <span className="flex items-center gap-2 font-sans text-[15px] font-semibold">
                    <ImagePlus size={17} /> {files.length ? "Add another" : "Choose the reel or screenshots"}
                  </span>
                  <span className="text-[15px] text-parchment-dim">A saved reel, a screen recording, or screenshots of the caption. Use both if the amounts are in the caption.</span>
                </button>
                {files.length > 0 && (
                  <ul className="border-t border-parchment/20">
                    {files.map((f, i) => (
                      <li key={`${f.name}-${i}`} className="flex items-center gap-3 border-b border-parchment/20 py-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-sans text-[14.5px] font-semibold">{isVideo(f) ? "Video" : "Picture"}: {f.name}</p>
                          <p className="text-[14px] text-parchment-muted">{Math.max(0.1, f.size / 1048576).toFixed(1)} MB</p>
                        </div>
                        <button className="icon-btn" aria-label={`Remove ${f.name}`} onClick={() => setFiles((all) => all.filter((_, j) => j !== i))}>
                          <X size={16} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <input className="input" inputMode="url" autoCapitalize="none" placeholder="Link to the post, to go back to it (optional)" aria-label="Link to the post" value={link} onChange={(e) => setLink(e.target.value)} />
                <p className="text-[14px] text-parchment-muted">In Instagram, tap Share, then Download. If there is no Download, take screenshots. The files go to Google to be read, and Sepra keeps only the recipe and one small picture.</p>
              </div>
            )}

            {how === "link" && (
              <div className="mt-5 space-y-4">
                <input className="input" inputMode="url" autoCapitalize="none" placeholder="Paste a link" aria-label="Link" value={link} onChange={(e) => setLink(e.target.value)} />
                {closed ? (
                  <div className="border-l-2 border-gold pl-3 text-[15px] text-parchment-dim">
                    <p>{closed} doesn&apos;t let Sepra read a post from its link. Save the reel or take screenshots, and I&apos;ll keep this link with the recipe.</p>
                    <button className="btn-ghost mt-3" onClick={() => setHow("reel")}>
                      <ImagePlus size={15} /> Add the reel
                    </button>
                  </div>
                ) : (
                  <p className="text-[15px] text-parchment-dim">Works with public YouTube videos and Shorts, and with most recipe websites.</p>
                )}
              </div>
            )}

            {how === "text" && (
              <div className="mt-5">
                <textarea className="input min-h-[180px]" placeholder="Paste a caption, or write it the way you would say it." aria-label="Recipe text" value={text} onChange={(e) => setText(e.target.value)} />
              </div>
            )}

            {error && <p role="alert" className="mt-4 border-l-2 border-oxblood-500 pl-3 text-[15px]">{error}</p>}
            <button className="btn-gold mt-5 w-full" disabled={!ok || busy} onClick={run}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              {busy ? (how === "text" ? "Reading…" : "Reading, this can take a minute…") : "Make the recipe"}
            </button>
          </fieldset>
        )}
        {!busy && (
          <button className="mt-4 font-sans text-[14.5px] font-semibold underline underline-offset-4 hover:text-gold" onClick={() => onDraft(emptyDraft(), null, false)}>
            Fill it in yourself instead
          </button>
        )}
      </Panel>
    </div>
  );
}

/* ───────────────────────── check and edit ───────────────────────── */

function EditRecipe({ r, onSave, onCancel }: { r: Recipe; onSave: (d: Draft, photo: string | null, photoChanged: boolean) => void; onCancel: () => void }) {
  const [saved, , { hydrated }] = useLocalStorage<string>(photoKey(r.id), "");
  const { id: _id, added: _added, ...draft } = r;
  if (!hydrated) return <div className="h-64" />;
  return <RecipeForm eyebrow="Edit recipe" start={draft} photo={saved || null} read={false} cancel="Cancel" onCancel={onCancel} onSave={(d, p) => onSave(d, p, p !== (saved || null))} />;
}

interface Row {
  id: string;
  amount: string;
  name: string;
  /** the reel didn't say how much */
  unsaid: boolean;
}
const numText = (n: number | null) => (n ? String(n) : "");
const readNum = (t: string) => {
  const n = Math.round(Number(t));
  return n > 0 ? n : null;
};

function RecipeForm({ eyebrow, start, photo: firstPhoto, read, cancel, onCancel, onSave }: {
  eyebrow: string;
  start: Draft;
  photo: string | null;
  /** came from a reel or link, so point out what it left unsaid */
  read: boolean;
  cancel: string;
  onCancel: () => void;
  onSave: (d: Draft, photo: string | null) => void;
}) {
  const row = (amount = "", name = "", unsaid = false): Row => ({ id: uid(), amount, name, unsaid });
  const [title, setTitle] = useState(start.title);
  const [serves, setServes] = useState(numText(start.serves));
  const [prep, setPrep] = useState(numText(start.prep));
  const [cook, setCook] = useState(numText(start.cook));
  const [link, setLink] = useState(start.url ?? "");
  const [tags, setTags] = useState(start.tags);
  const [photo, setPhoto] = useState(firstPhoto);
  const [img, setImg] = useState(start.img);
  const [error, setError] = useState("");
  const [parts, setParts] = useState(() =>
    start.parts.map((p) => ({ id: uid(), name: p.name, rows: p.items.length ? p.items.map((i) => row(formatAmount(i), i.name, read && !formatAmount(i))) : [row()] })),
  );
  const [steps, setSteps] = useState(() => (start.steps.length ? start.steps : [""]).map((t) => ({ id: uid(), text: t })));
  const pick = useRef<HTMLInputElement>(null);

  const unsaid = read ? parts.flatMap((p) => p.rows).filter((r) => r.unsaid && !r.amount).length + [serves, prep, cook].filter((x) => !x).length : 0;
  const editRow = (part: string, id: string, patch: Partial<Row>) => setParts((all) => all.map((p) => (p.id === part ? { ...p, rows: p.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) } : p)));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError("Give the recipe a name first.");
    const url = link.trim() ? readUrl(link) : null;
    if (link.trim() && !url) return setError("That link doesn't look right. Paste it again, or clear it.");
    const { url: _u, img: _i, total, ...rest } = start;
    const counted = new Map(start.parts.flatMap((p) => p.items).filter((i) => i.kcal !== undefined).map((i) => [lineOf(i), { kcal: i.kcal }]));
    const newParts = parts
      .map((p) => ({
        name: p.name.trim(),
        items: p.rows.filter((r) => r.name.trim()).map((r) => {
          const item = { ...parseAmount(r.amount), name: r.name.trim() };
          return { ...item, ...counted.get(lineOf(item)) };
        }),
      }))
      .filter((p) => p.items.length);
    // Changed ingredients make the old nutrition wrong. Leaving it out has the recipe page work it out again.
    const lines = (ps: Draft["parts"]) => ps.flatMap((p) => p.items.map(lineOf)).join("\n");
    const keepTotal = total && (lines(newParts) === lines(start.parts) || !loadGeminiCfg());
    onSave(
      {
        ...rest,
        title: title.trim(),
        serves: readNum(serves),
        prep: readNum(prep),
        cook: readNum(cook),
        tags,
        ...(url ? { url } : {}),
        ...(img ? { img } : {}),
        ...(keepTotal ? { total } : {}),
        parts: newParts,
        steps: steps.map((s) => s.text.trim()).filter(Boolean),
      },
      photo,
    );
  };

  const field = (label: string, value: string, set: (v: string) => void) => {
    const missing = read && !value;
    return (
      <label className={cn("font-sans text-[13px] font-semibold", missing ? "text-gold" : "text-parchment-muted")}>
        {label}
        {missing && ", not said"}
        <input className={cn("input", missing && "!border-gold")} type="number" min={1} step={1} inputMode="numeric" value={value} onChange={(e) => set(e.target.value)} />
      </label>
    );
  };

  return (
    <form onSubmit={save} className="mx-auto max-w-2xl">
      <Panel eyebrow={eyebrow} action={<button type="button" className="btn-ghost" onClick={onCancel}>{cancel}</button>}>
        <textarea
          rows={1}
          aria-label="Recipe name"
          placeholder="Name of the dish"
          value={title}
          onChange={(e) => setTitle(e.target.value.replace(/\n/g, " "))}
          className="input resize-none !border-0 !border-b !border-parchment/40 !bg-transparent !px-0.5 !text-[26px] font-extrabold leading-tight tracking-[-0.02em] [field-sizing:content]"
        />
        {unsaid > 0 && (
          <p className="mt-4 border-l-2 border-gold pl-3 text-[15px] text-parchment-dim">
            {unsaid === 1 ? "One thing was" : `${unsaid} things were`} not said in the original. Look for the red marks, and fill them in or leave them.
          </p>
        )}
        <div className="mt-5 grid grid-cols-3 gap-x-5">
          {field("Serves", serves, setServes)}
          {field("Prep, min", prep, setPrep)}
          {field("Cook, min", cook, setCook)}
        </div>

        <h3 className="mt-8 font-display text-[22px] font-extrabold">Ingredients</h3>
        {parts.map((p) => (
          <div key={p.id} className="mt-2">
            {(parts.length > 1 || p.name) && (
              <input className="input !border-0 font-bold" placeholder="Part of the dish, such as Sauce" aria-label="Part of the dish" value={p.name} onChange={(e) => setParts((all) => all.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)))} />
            )}
            <ul>
              {p.rows.map((r) => (
                <li key={r.id} className="flex items-center gap-2 border-b border-parchment/20">
                  <input
                    className={cn("input !w-24 shrink-0 !border-0 font-bold", r.unsaid && !r.amount && "placeholder:!text-gold")}
                    placeholder={r.unsaid ? "how much?" : "amount"}
                    aria-label={`Amount of ${r.name || "ingredient"}`}
                    value={r.amount}
                    onChange={(e) => editRow(p.id, r.id, { amount: e.target.value })}
                  />
                  <textarea rows={1} className="input min-w-0 flex-1 resize-none !border-0 !bg-transparent !px-0.5 leading-snug [field-sizing:content]" placeholder="ingredient" aria-label="Ingredient" value={r.name} onChange={(e) => editRow(p.id, r.id, { name: e.target.value.replace(/\n/g, " ") })} />
                  <button type="button" className="icon-btn shrink-0" aria-label={`Remove ${r.name || "ingredient"}`} onClick={() => setParts((all) => all.map((x) => (x.id === p.id ? { ...x, rows: x.rows.filter((y) => y.id !== r.id) } : x)))}>
                    <X size={15} />
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="mt-2 flex items-center gap-1.5 py-1 font-sans text-[14.5px] font-semibold hover:text-gold" onClick={() => setParts((all) => all.map((x) => (x.id === p.id ? { ...x, rows: [...x.rows, row()] } : x)))}>
              <Plus size={15} /> Ingredient
            </button>
          </div>
        ))}
        <button type="button" className="mt-1 flex items-center gap-1.5 py-1 font-sans text-[14.5px] font-semibold text-parchment-muted hover:text-gold" onClick={() => setParts((all) => [...all, { id: uid(), name: "", rows: [row()] }])}>
          <Plus size={15} /> Another part, such as a sauce
        </button>

        <h3 className="mt-8 font-display text-[22px] font-extrabold">Method</h3>
        <ol className="mt-2 space-y-3">
          {steps.map((s, i) => (
            <li key={s.id} className="flex items-start gap-2">
              <span className="w-6 shrink-0 pt-1.5 font-display text-[22px] font-extrabold leading-none text-gold">{i + 1}</span>
              <textarea rows={2} className="input min-w-0 flex-1 [field-sizing:content]" aria-label={`Step ${i + 1}`} value={s.text} onChange={(e) => setSteps((all) => all.map((x) => (x.id === s.id ? { ...x, text: e.target.value } : x)))} />
              <button type="button" className="icon-btn shrink-0" aria-label={`Remove step ${i + 1}`} onClick={() => setSteps((all) => all.filter((x) => x.id !== s.id))}>
                <X size={15} />
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className="mt-2 flex items-center gap-1.5 py-1 font-sans text-[14.5px] font-semibold hover:text-gold" onClick={() => setSteps((all) => [...all, { id: uid(), text: "" }])}>
          <Plus size={15} /> Step
        </button>

        <h3 className="mt-8 font-display text-[22px] font-extrabold">Tags</h3>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-sans text-[14.5px] font-semibold">
          {TAGS.map((t) => {
            const on = tags.includes(t);
            return (
              <button type="button" key={t} aria-pressed={on} className={cn("border-b-2 py-1", on ? "border-gold" : "border-transparent text-parchment-muted hover:text-parchment")} onClick={() => setTags((all) => (on ? all.filter((x) => x !== t) : [...all, t]))}>
                {t}
              </button>
            );
          })}
        </div>

        <h3 className="mt-8 font-display text-[22px] font-extrabold">Picture and link</h3>
        <input
          ref={pick}
          type="file"
          accept="image/*,video/*"
          aria-label="Picture"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            const p = await makePhoto(f, 1);
            setError(p ? "" : "This browser can't open that picture. Try a screenshot of it.");
            if (p) setPhoto(p);
          }}
        />
        <div className="mt-3 flex items-end gap-3">
          {(photo || img) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo ?? img} alt="Picture of the dish" className="h-24 w-32 object-cover" />
          )}
          <button type="button" className="btn-ghost" onClick={() => pick.current?.click()}>
            <ImagePlus size={15} /> {photo || img ? "Change" : "Add a picture"}
          </button>
          {(photo || img) && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Remove the picture"
              onClick={() => {
                setPhoto(null);
                setImg(undefined);
              }}
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
        <input className="input mt-4" inputMode="url" autoCapitalize="none" placeholder="Link to the original (optional)" aria-label="Link to the original" value={link} onChange={(e) => setLink(e.target.value)} />

        {error && <p role="alert" className="mt-4 border-l-2 border-oxblood-500 pl-3 text-[15px]">{error}</p>}
        <button type="submit" className="btn-gold mt-6 w-full">
          Save recipe
        </button>
      </Panel>
    </form>
  );
}

/* ───────────────────────── one recipe ───────────────────────── */

const Cal = ({ n }: { n: number | null }) => (n === null ? null : <span className="whitespace-nowrap font-sans text-[14px] font-normal text-parchment-muted">({n} cal)</span>);

type Counted = Required<Pick<Recipe, "total" | "parts">>;

function NutritionFacts({ r, onCounted }: { r: Recipe; onCounted: (c: Counted) => void }) {
  const { gemini } = useAiConfig();
  const [error, setError] = useState("");
  const [tries, setTries] = useState(0);
  const per = perServing(r);
  const key = gemini?.key;
  const needed = r.parts.length > 0 && (!per || r.parts.some((p) => partKcal(r, p.items) === null));
  const latest = useRef({ r, onCounted });
  latest.current = { r, onCounted };

  // Recipes typed in, edited, or saved before nutrition was always given: worked out once, then kept.
  useEffect(() => {
    if (!needed || !key) return;
    let left = false;
    setError("");
    estimateNutrition(key, latest.current.r).then(
      (c) => !left && latest.current.onCounted(c),
      (e) => !left && setError(e instanceof Error ? e.message : "That didn't work. Try again."),
    );
    return () => {
      left = true;
    };
  }, [needed, key, tries]);

  if (!per && !needed) return null;
  const facts: [string, string][] = [["Calories", `${per?.kcal ?? "–"}`], ["Protein", per ? `${per.protein} g` : "–"], ["Carbs", per ? `${per.carbs} g` : "–"], ["Fat", per ? `${per.fat} g` : "–"]];
  return (
    <section aria-label="Nutrition" className="mt-4">
      <h3 className="font-sans text-[14.5px] font-semibold">
        Nutrition, {r.serves ? "per serving" : "whole recipe"}
      </h3>
      <dl className="mt-1.5 grid grid-cols-4 border-y border-parchment/30 py-2.5">
        {facts.map(([k, v]) => (
          <div key={k} className="flex flex-col-reverse">
            <dt className="font-sans text-[13px] text-parchment-muted">{k}</dt>
            <dd className="font-display text-[21px] font-bold leading-tight tabular">{v}</dd>
          </div>
        ))}
      </dl>
      <p role="status" className="mt-1.5 text-[13.5px] italic text-parchment-muted">
        {!needed
          ? `A rough AI estimate. Calories in brackets are ${r.serves ? "per serving" : "for the whole recipe. Edit it and add how many it serves to see one serving"}.`
          : !key
            ? "Add your Gemini key under Add, and this is worked out for you."
            : error || (per ? "Working out each ingredient…" : "Working it out from the ingredients…")}
      </p>
      {needed && error && (
        <button className="btn-ghost mt-2" onClick={() => setTries((n) => n + 1)}>
          Try again
        </button>
      )}
    </section>
  );
}

function RecipePage({ r, onBack, onCounted, onEdit, onDelete }: { r: Recipe; onBack: () => void; onCounted: (c: Counted) => void; onEdit: () => void; onDelete: () => void }) {
  const base = r.serves ?? 1;
  const [n, setN] = useState(base);
  const [tab, setTab] = useState<"ing" | "how">("ing");
  const [got, setGot] = useState<string[]>([]);
  const [sure, setSure] = useState(false);
  const [saved] = useLocalStorage<string>(photoKey(r.id), "");
  const hasPhoto = !!(saved || r.img);
  const from = r.url ? siteName(r.url) : "";

  const ingredients = (
    <div>
      <div className="flex items-center justify-between border-b border-parchment/30 pb-2">
        <span className="flex items-center gap-1.5 font-sans text-[14.5px] font-semibold">
          <Users size={15} /> {r.serves ? "Serves" : "Times the recipe"}
        </span>
        <span className="flex items-center gap-1">
          <button className="icon-btn" aria-label="Fewer" disabled={n <= 1} onClick={() => setN(n - 1)}>
            <Minus size={15} />
          </button>
          <span aria-live="polite" className="w-8 text-center font-display text-[20px] font-bold tabular">{n}</span>
          <button className="icon-btn" aria-label="More" disabled={n >= 99} onClick={() => setN(n + 1)}>
            <Plus size={15} />
          </button>
        </span>
      </div>
      {r.parts.length === 0 && <p className="mt-4 text-[16px] italic text-parchment-muted">No ingredients written down.</p>}
      {r.parts.map((p, pi) => (
        <div key={pi} className="mt-5 first-of-type:mt-3">
          {p.name && (
            <h3 className="font-display text-[20px] font-bold">
              {p.name} <Cal n={partKcal(r, p.items)} />
            </h3>
          )}
          <ul>
            {p.items.map((i, ii) => {
              const id = `${pi}.${ii}`;
              const on = got.includes(id);
              const amount = formatAmount(i, n / base);
              return (
                <li key={id}>
                  <button role="checkbox" aria-checked={on} className="flex w-full items-center gap-3 border-b border-parchment/20 py-2.5 text-left" onClick={() => setGot((g) => (on ? g.filter((x) => x !== id) : [...g, id]))}>
                    <span className={cn("grid h-5 w-5 shrink-0 place-items-center border-[1.5px]", on ? "border-parchment bg-parchment text-obsidian" : "border-parchment/50")}>{on && <Check size={13} strokeWidth={3} />}</span>
                    <span className={cn("min-w-0 break-words text-[16.5px]", on && "text-parchment-muted line-through")}>
                      {amount && <b>{amount} </b>}
                      {i.name} <Cal n={partKcal(r, [i])} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );

  const method = r.steps.length ? (
    <ol className="space-y-5">
      {r.steps.map((s, i) => (
        <li key={i} className="flex gap-4 border-b border-parchment/20 pb-5">
          <span className="w-7 shrink-0 font-display text-[28px] font-extrabold leading-none text-gold tabular">{i + 1}</span>
          <p className="min-w-0 break-words text-[17px] leading-snug">{s}</p>
        </li>
      ))}
    </ol>
  ) : (
    <p className="text-[16px] italic text-parchment-muted">No steps written down.</p>
  );

  return (
    <article>
      <div className="mb-3 flex items-center justify-between">
        <button className="flex items-center gap-1.5 py-2 font-sans text-[14.5px] font-semibold hover:text-gold" onClick={onBack}>
          <ArrowLeft size={16} /> All recipes
        </button>
        {sure ? (
          <span className="flex items-center gap-2">
            <button className="btn-ghost" onClick={() => setSure(false)}>Keep</button>
            <button className="btn-oxblood" onClick={onDelete}>Delete</button>
          </span>
        ) : (
          <span className="flex items-center">
            <button className="icon-btn" aria-label="Edit recipe" onClick={onEdit}>
              <Pencil size={16} />
            </button>
            <button className="icon-btn" aria-label="Delete recipe" onClick={() => setSure(true)}>
              <Trash2 size={16} />
            </button>
          </span>
        )}
      </div>

      <div className={cn("grid items-end gap-x-10 gap-y-4 border-t-2 border-parchment pt-4", hasPhoto && "md:grid-cols-[1fr_1.1fr]")}>
        <div className="order-2 min-w-0 md:order-1">
          {r.tags.length > 0 && <p className="eyebrow">{r.tags.join(", ")}</p>}
          <h2 className="mt-1 break-words font-display text-[34px] font-extrabold leading-[1.02] tracking-[-0.025em] md:text-[46px]">{r.title}</h2>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-parchment-dim">
            {minutes(r) > 0 && (
              <span className="flex items-center gap-1.5">
                <Clock size={14} /> {[r.prep && `${r.prep} min prep`, r.cook && `${r.cook} min cooking`].filter(Boolean).join(", ")}
              </span>
            )}
            {r.url ? (
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 underline underline-offset-4 hover:text-gold">
                {r.by ? `${r.by} on ${from}` : from} <ExternalLink size={13} />
              </a>
            ) : (
              r.by && <span>By {r.by}</span>
            )}
          </p>
          <NutritionFacts r={r} onCounted={onCounted} />
        </div>
        {hasPhoto && <Photo r={r} className="order-1 h-52 md:order-2 md:h-80" />}
      </div>

      <div className="mt-6 lg:hidden">
        <Segmented value={tab} onChange={setTab} options={[{ value: "ing", label: "Ingredients" }, { value: "how", label: "Method" }]} />
        <div className="mt-4">{tab === "ing" ? ingredients : method}</div>
      </div>
      <div className="mt-8 hidden gap-12 lg:grid lg:grid-cols-[1fr_1.2fr]">
        {ingredients}
        <div>
          <h3 className="mb-4 border-b border-parchment/30 pb-3 font-display text-[24px] font-extrabold leading-none">Method</h3>
          {method}
        </div>
      </div>
    </article>
  );
}
