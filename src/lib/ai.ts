"use client";

/**
 * AI connections. Two separate keys, so each assistant has its own free allowance:
 *  - the general assistant uses an OpenAI-style chat service (Groq by default),
 *  - the FIRAC maker uses Google Gemini, which reads whole PDFs.
 *
 * Keys live in this browser (`lifeos:ai-*`), sync to the account's other devices with
 * Pro sync, stay out of backup files, and requests go straight from the browser to
 * the provider.
 */
import { useEffect, useState } from "react";

// Under lifeos: so Pro sync carries the linked AI keys to every signed-in device.
const CHAT_KEY = "lifeos:ai-chat";
const GEM_KEY = "lifeos:ai-gemini";
const OLD_KEYS: [string, string][] = [
  ["lifeos-ai:chat", CHAT_KEY],
  ["lifeos-ai:gemini", GEM_KEY],
];
const EVT = "lifeos-ai-config";

/* ───────────────────────── providers & stored settings ───────────────────────── */

export type ChatProviderId = "groq" | "openrouter" | "deepseek";

export interface ChatProvider {
  id: ChatProviderId;
  name: string;
  base: string;
  keyUrl: string;
  keyLabel: string;
  blurb: string;
}

export const CHAT_PROVIDERS: Record<ChatProviderId, ChatProvider> = {
  groq: {
    id: "groq",
    name: "Groq",
    base: "https://api.groq.com/openai/v1",
    keyUrl: "https://console.groq.com/keys",
    keyLabel: "console.groq.com/keys",
    blurb: "Free, very fast, generous daily requests. Recommended.",
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    base: "https://openrouter.ai/api/v1",
    keyUrl: "https://openrouter.ai/settings/keys",
    keyLabel: "openrouter.ai/settings/keys",
    blurb: "Free models, about 50 requests a day (1,000 after a one-time $10 top-up).",
  },
  deepseek: {
    id: "deepseek",
    name: "DeepSeek",
    base: "https://api.deepseek.com",
    keyUrl: "https://platform.deepseek.com/api_keys",
    keyLabel: "platform.deepseek.com/api_keys",
    blurb: "Not free, but under a cent for most chats. Needs a small top-up.",
  },
};

export interface ChatCfg {
  provider: ChatProviderId;
  key: string;
}
export interface GeminiCfg {
  key: string;
}

let migrated = false;
/** Move keys saved under the old device-only names. */
function migrate() {
  if (migrated) return;
  migrated = true;
  try {
    for (const [from, to] of OLD_KEYS) {
      const v = localStorage.getItem(from);
      if (v !== null) {
        if (localStorage.getItem(to) === null) localStorage.setItem(to, v);
        localStorage.removeItem(from);
      }
    }
  } catch {}
}

function read<T>(k: string): T | null {
  migrate();
  try {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function write(k: string, v: unknown) {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, JSON.stringify(v));
  } catch {}
  window.dispatchEvent(new Event(EVT));
}

export const loadChatCfg = () => {
  const c = read<ChatCfg>(CHAT_KEY);
  return c?.key && CHAT_PROVIDERS[c.provider] ? c : null;
};
export const saveChatCfg = (c: ChatCfg | null) => write(CHAT_KEY, c);
export const loadGeminiCfg = () => {
  const c = read<GeminiCfg>(GEM_KEY);
  return c?.key ? c : null;
};
export const saveGeminiCfg = (c: GeminiCfg | null) => write(GEM_KEY, c);

/** Current settings, kept up to date across the page. */
export function useAiConfig() {
  const [cfg, setCfg] = useState<{ chat: ChatCfg | null; gemini: GeminiCfg | null; ready: boolean }>({ chat: null, gemini: null, ready: false });
  useEffect(() => {
    const sync = () => setCfg({ chat: loadChatCfg(), gemini: loadGeminiCfg(), ready: true });
    sync();
    window.addEventListener(EVT, sync);
    window.addEventListener("storage", sync);
    window.addEventListener("lifeos-sync-applied", sync);
    return () => {
      window.removeEventListener(EVT, sync);
      window.removeEventListener("storage", sync);
      window.removeEventListener("lifeos-sync-applied", sync);
    };
  }, []);
  return cfg;
}

/* ───────────────────────── errors ───────────────────────── */

export class AiError extends Error {
  kind: "key" | "quota" | "network" | "blocked" | "other";
  /** the service refused the AI's own tool call; it can put that right if told why */
  badCall?: string;
  /** seconds until it's worth trying again, when that's soon */
  wait?: number;
  constructor(kind: AiError["kind"], message: string) {
    super(message);
    this.kind = kind;
  }
}

function netError(e: unknown) {
  if (e instanceof AiError) return e;
  const m = e instanceof Error ? e.message : String(e);
  if (/abort|timeout|timed out/i.test(m)) return new AiError("network", "The AI took too long to answer. Try again, or use a shorter document.");
  return new AiError("network", "Couldn't reach the AI service. Check your connection and try again.");
}

async function bodyMessage(r: Response) {
  try {
    const j = await r.clone().json();
    return (j?.error?.message as string) || (j?.error as string) || (j?.message as string) || "";
  } catch {
    return "";
  }
}

const QUOTA_MSG = "The free daily limit for this AI is used up. It resets by tomorrow, or use another key.";

/* ───────────────────────── chat services (Groq / OpenRouter / DeepSeek) ───────────────────────── */

const modelCache = new Map<string, string[]>();

const GROQ_PREFERRED = ["llama-3.3-70b-versatile", "openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.1-8b-instant"];

export async function chatModels(cfg: ChatCfg, fresh = false): Promise<string[]> {
  const ck = cfg.provider + cfg.key.slice(-6);
  if (!fresh && modelCache.has(ck)) return modelCache.get(ck)!;
  const p = CHAT_PROVIDERS[cfg.provider];
  let r: Response;
  try {
    r = await fetch(`${p.base}/models`, { headers: { Authorization: `Bearer ${cfg.key}` }, signal: AbortSignal.timeout(20_000) });
  } catch (e) {
    throw netError(e);
  }
  if (r.status === 401 || r.status === 403) throw new AiError("key", `${p.name} didn't accept this key. Copy it again from ${p.keyLabel}.`);
  if (!r.ok) throw new AiError("other", `${p.name} said: ${(await bodyMessage(r)) || r.status}`);
  const j = (await r.json()) as { data?: { id: string; context_length?: number; supported_parameters?: string[] }[] };
  const all = j.data ?? [];
  let ids: string[] = [];
  if (cfg.provider === "groq") {
    const have = new Set(all.map((m) => m.id));
    ids = GROQ_PREFERRED.filter((m) => have.has(m));
    if (!ids.length) ids = all.map((m) => m.id).filter((id) => /llama|gpt-oss|qwen/i.test(id) && !/guard|whisper|tts|prompt|vision/i.test(id)).slice(0, 3);
  } else if (cfg.provider === "openrouter") {
    ids = all
      .filter((m) => m.id.endsWith(":free") && m.supported_parameters?.includes("tools"))
      .sort((a, b) => (b.context_length ?? 0) - (a.context_length ?? 0))
      .slice(0, 4)
      .map((m) => m.id);
  } else {
    ids = ["deepseek-chat"];
  }
  if (!ids.length) throw new AiError("other", `${p.name} has no suitable model available for this key right now.`);
  modelCache.set(ck, ids);
  return ids;
}

export type ChatMsg =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[] }
  | { role: "tool"; tool_call_id: string; content: string };

export interface ToolDef {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

/** Seconds a "too many requests" answer asks for ("try again in 1m2.5s"), if it says. */
function waitFor(r: Response, detail: string) {
  const m = detail.match(/try again in (?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)(ms|s))?/i);
  if (m && (m[1] || m[2] || m[3])) return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + (m[4] === "ms" ? Number(m[3]) / 1000 : Number(m[3] ?? 0));
  return Number(r.headers.get("retry-after")) || null;
}

/**
 * One model turn. If every model is only busy for a moment (free plans count tokens per minute),
 * it waits and tries once more. If they all made a tool call the service refused, they're told why and tried again.
 */
export async function chatComplete(cfg: ChatCfg, messages: ChatMsg[], tools: ToolDef[], json = false) {
  try {
    return await tryModels(cfg, messages, tools, json);
  } catch (e) {
    if (e instanceof AiError && e.badCall)
      return tryModels(cfg, [...messages, { role: "user", content: `(Note from the app, not the user: your last tool call was rejected: ${e.badCall}\nCorrect the call, or answer from the data you already have.)` }], tools, json);
    if (!(e instanceof AiError) || e.wait === undefined) throw e;
    await new Promise((res) => setTimeout(res, e.wait! * 1000 + 500));
    return tryModels(cfg, messages, tools, json);
  }
}

/**
 * If a model's free allowance is spent (or it misbehaves), the next one is tried.
 * With no tools and `json`, the model is asked for a single JSON object instead.
 */
async function tryModels(cfg: ChatCfg, messages: ChatMsg[], tools: ToolDef[], json: boolean) {
  const p = CHAT_PROVIDERS[cfg.provider];
  const models = await chatModels(cfg);
  let last: AiError | null = null;
  let soonest = Infinity;
  for (const model of models) {
    let r: Response;
    try {
      r = await fetch(`${p.base}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages,
          ...(tools.length ? { tools, tool_choice: "auto" } : {}),
          ...(json ? { response_format: { type: "json_object" } } : {}),
          temperature: json ? 0.2 : 0.3,
        }),
        signal: AbortSignal.timeout(60_000),
      });
    } catch (e) {
      throw netError(e);
    }
    if (r.ok) {
      const j = await r.json();
      const msg = j?.choices?.[0]?.message;
      if (msg) return msg as Extract<ChatMsg, { role: "assistant" }>;
      last = new AiError("other", "The AI sent an empty answer. Try again.");
      continue;
    }
    const detail = await bodyMessage(r);
    if (r.status === 401 || r.status === 403) throw new AiError("key", `${p.name} didn't accept this key. Open the key settings and paste it again.`);
    if (r.status === 429) {
      const wait = waitFor(r, detail);
      if (wait !== null) soonest = Math.min(soonest, wait);
      last = new AiError("quota", QUOTA_MSG);
      continue;
    }
    if (r.status === 413 || /request too large|context.length/i.test(detail)) {
      last = new AiError("other", "That was too much for this AI to read at once. Ask about one part of it, or clear the chat and try again.");
      continue;
    }
    if (/tool call validation|did not match schema|tool_use_failed|failed_generation|failed to (call|parse)/i.test(detail)) {
      last = new AiError("other", "The AI got muddled looking that up. Ask again, or put it another way.");
      last.badCall = detail.slice(0, 600);
      continue;
    }
    if (r.status === 404 || r.status >= 500 || /decommission|not found|does not exist/i.test(detail)) {
      last = new AiError("other", `${p.name} had trouble with ${model}. ${detail}`.trim());
      continue;
    }
    throw new AiError("other", `${p.name} said: ${detail || r.status}`);
  }
  if (soonest <= 300) {
    last = new AiError("quota", "The AI's free allowance for this minute is used up. Wait a minute and ask again.");
    if (soonest <= 45) last.wait = soonest;
  }
  throw last ?? new AiError("other", "No AI model answered.");
}

/* ───────────────────────── Gemini ───────────────────────── */

const GEM = "https://generativelanguage.googleapis.com/v1beta";
let gemCache: { key: string; models: string[] } | null = null;

// Google keeps listing some retired models (e.g. gemini-2.5-flash for new keys) but answers 404 for them.
// Remember those on this device so they are skipped from then on.
const GEM_DEAD = "lifeos:gemini-dead-models";
function deadModels(): string[] {
  try {
    return JSON.parse(localStorage.getItem(GEM_DEAD) || "[]") as string[];
  } catch {
    return [];
  }
}
function markDead(model: string) {
  try {
    localStorage.setItem(GEM_DEAD, JSON.stringify([...new Set([...deadModels(), model])].slice(-50)));
  } catch {}
  if (gemCache) gemCache = { ...gemCache, models: gemCache.models.filter((m) => m !== model) };
}

export async function geminiModels(key: string, fresh = false): Promise<string[]> {
  if (!fresh && gemCache?.key === key) return gemCache.models;
  let r: Response;
  try {
    r = await fetch(`${GEM}/models?pageSize=200`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(20_000) });
  } catch (e) {
    throw netError(e);
  }
  if (r.status === 400 || r.status === 401 || r.status === 403) throw new AiError("key", "Google didn't accept this key. Copy it again from aistudio.google.com/apikey.");
  if (!r.ok) throw new AiError("other", `Google said: ${(await bodyMessage(r)) || r.status}`);
  const j = (await r.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
  const dead = fresh ? [] : deadModels();
  if (fresh) localStorage.removeItem(GEM_DEAD);
  const names = (j.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""))
    .filter((n) => !dead.includes(n));
  const ver = (n: string) => parseFloat(/gemini-(\d+(?:\.\d+)?)/.exec(n)?.[1] ?? "0");
  const stable = (re: RegExp) => names.filter((n) => re.test(n)).sort((a, b) => ver(b) - ver(a));
  // The newest three of each kind, so the lighter models are never crowded out by older Flash ones.
  let models = [...stable(/^gemini-[\d.]+-flash$/).slice(0, 3), ...stable(/^gemini-[\d.]+-flash-lite$/).slice(0, 3)];
  if (!models.length) models = names.filter((n) => /flash/.test(n) && !/image|tts|live|audio|embed|thinking|robotics/.test(n)).slice(0, 4);
  if (!models.length) throw new AiError("other", "Google has no suitable model available for this key right now.");
  gemCache = { key, models };
  return models;
}

export type GemPart = { text: string } | { inline_data: { mime_type: string; data: string } } | { file_data: { file_uri: string } };

/**
 * Returns the model's text. Moves to the next model when one's free allowance is spent.
 * `openLinks`: Google fetches the web addresses in the text; fails unless it really opened one, so
 * nothing is made up about a page it couldn't see. Can't be combined with `schema`.
 */
export async function geminiGenerate(key: string, opts: { system: string; parts: GemPart[]; schema?: Record<string, unknown>; fast?: boolean; openLinks?: boolean }) {
  const all = await geminiModels(key);
  // Fast: the lighter models first (quicker, and a bigger free daily allowance). Careful: the stronger ones first.
  const lite = all.filter((m) => /lite/.test(m));
  const full = all.filter((m) => !/lite/.test(m));
  const models = opts.fast ? [...lite, ...full] : [...full, ...lite];
  let last: AiError | null = null;
  let quota = false;
  for (const model of models) {
    // Newer Flash models "think" before answering, which is slow for a plain summary. Ask for little or none.
    const thinking = opts.fast ? (/gemini-2\./.test(model) ? { thinkingBudget: 0 } : /gemini-([3-9])/.test(model) ? { thinkingLevel: "low" } : null) : null;
    const call = (withThinking: boolean) =>
      fetch(`${GEM}/models/${model}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: opts.system }] },
          contents: [{ role: "user", parts: opts.parts }],
          ...(opts.openLinks ? { tools: [{ url_context: {} }] } : {}),
          generationConfig: {
            temperature: 0.2,
            ...(withThinking && thinking ? { thinkingConfig: thinking } : {}),
            ...(opts.schema ? { responseMimeType: "application/json", responseSchema: opts.schema } : {}),
          },
        }),
        signal: AbortSignal.timeout(180_000),
      });
    let r: Response;
    try {
      r = await call(true);
      // some models refuse the thinking setting: repeat without it
      if (r.status === 400 && thinking && /think/i.test(await bodyMessage(r))) r = await call(false);
    } catch (e) {
      throw netError(e);
    }
    if (r.ok) {
      const j = await r.json();
      if (opts.openLinks) {
        const pages = (j?.candidates?.[0]?.urlContextMetadata?.urlMetadata ?? []) as { urlRetrievalStatus?: string }[];
        if (!pages.some((p) => p.urlRetrievalStatus === "URL_RETRIEVAL_STATUS_SUCCESS")) {
          last = new AiError("blocked", "Google couldn't open that page.");
          continue;
        }
      }
      const parts = (j?.candidates?.[0]?.content?.parts ?? []) as { text?: string; thought?: boolean }[];
      const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join("");
      if (text.trim()) return text;
      const why = j?.promptFeedback?.blockReason || j?.candidates?.[0]?.finishReason;
      last = new AiError("blocked", `Gemini returned nothing${why ? ` (${why})` : ""}. Try different text, or a smaller file.`);
      continue;
    }
    const detail = await bodyMessage(r);
    if (r.status === 400 && /api key|API_KEY/i.test(detail)) throw new AiError("key", "Google didn't accept this key. Open the key settings and paste it again.");
    if (r.status === 401 || r.status === 403) throw new AiError("key", `Google refused the request. ${detail}`.trim());
    if (r.status === 429) {
      quota = true;
      last = new AiError("quota", QUOTA_MSG);
      continue;
    }
    if (r.status === 404 || r.status >= 500) {
      if (r.status === 404 || /no longer available|not found|deprecated|retired/i.test(detail)) markDead(model);
      // a used-up allowance on another model is the more useful thing to tell the person
      if (!quota) last = new AiError("other", `Google had trouble with ${model}. ${detail}`.trim());
      continue;
    }
    throw new AiError("other", `Google said: ${detail || r.status}`);
  }
  throw last ?? new AiError("other", "No Gemini model answered.");
}
