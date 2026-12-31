import assert from "node:assert/strict";
import test from "node:test";

/* Two browsers and one account server, all in memory. */
class Storage {
  map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, String(v));
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}
type Row = { user_id: string; key: string; value: string | null; deleted: boolean; updated_at: string };
const server = new Map<string, Row>();
let tick = Date.now() * 1000;
const stamp = () => {
  tick = Math.max(tick + 1, Date.now() * 1000);
  return new Date(tick / 1000).toISOString().replace("Z", String(tick % 1000).padStart(3, "0") + "+00:00");
};
/** Runs just before the next write reaches the server, as another device's write would. */
let beforeWrite: (() => void) | null = null;
let uid = "";

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const put = (r: Partial<Row> & { key: string }) => {
  const id = `${uid}|${r.key}`;
  const row = { ...(server.get(id) ?? { user_id: uid, deleted: false, value: null }), ...r, updated_at: stamp() } as Row;
  server.set(id, row);
  return row;
};
const fakeFetch = async (input: unknown, init?: RequestInit) => {
  const req = new Request(input as string, init);
  const q = new URL(req.url).searchParams;
  const eq = (k: string) => q.get(k)?.replace(/^eq\./, "");
  if (req.method === "GET") {
    const rows = [...server.values()].filter((r) => r.user_id === uid && (!q.get("updated_at") || r.updated_at > q.get("updated_at")!.slice(3)) && (!q.get("key") || q.get("key")!.slice(4, -1).split(",").map((k) => k.replace(/"/g, "")).includes(r.key)));
    return reply(200, rows.sort((a, b) => a.updated_at.localeCompare(b.updated_at)));
  }
  beforeWrite?.();
  beforeWrite = null;
  const body = await req.json();
  if (req.method === "PATCH") {
    const cur = server.get(`${eq("user_id")}|${eq("key")}`);
    return reply(200, cur && cur.updated_at === eq("updated_at") ? [put({ ...body, key: cur.key })] : []);
  }
  const rows = [body].flat() as Row[];
  if (!/merge-duplicates/.test(req.headers.get("prefer") ?? "") && rows.some((r) => server.has(`${uid}|${r.key}`))) return reply(409, { code: "23505", message: "duplicate key" });
  return reply(201, rows.map(put));
};

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://account.test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test";
const g = globalThis as unknown as Record<string, unknown>;
g.Storage = Storage;
g.window = globalThis;
g.fetch = fakeFetch;
if (!g.dispatchEvent) {
  const t = new EventTarget();
  for (const m of ["addEventListener", "removeEventListener", "dispatchEvent"] as const) g[m] = t[m].bind(t);
}
g.localStorage = new Storage();
const { SyncEngine, installTracking } = await import("@/lib/sync");
const { adoptGuest, claimDevice, clearDevice } = await import("@/lib/deviceOwner");
installTracking();

const on = <T>(d: Storage, f: () => T): T => {
  g.localStorage = d;
  return f();
};
const sync = async (d: Storage, who = uid) => {
  g.localStorage = d;
  assert.equal(await new SyncEngine(who, () => {}).finish(), true);
};
const read = (d: Storage, k: string) => JSON.parse(d.getItem(`lifeos:${k}`) ?? "null");
const write = (d: Storage, k: string, v: unknown) => on(d, () => localStorage.setItem(`lifeos:${k}`, JSON.stringify(v)));
const ids = (d: Storage) => (read(d, "tasks") as { id: string }[]).map((t) => t.id).sort().join();
const T = (id: string) => ({ id, text: id, priority: "A", done: false });

async function twoDevices(account: string) {
  uid = account;
  const [pc, phone] = [new Storage(), new Storage()];
  write(pc, "tasks", [T("shared")]);
  await sync(pc);
  await sync(phone);
  assert.equal(ids(phone), "shared");
  return [pc, phone];
}

test("items added on both devices while one is offline are both kept", async () => {
  const [pc, phone] = await twoDevices("u1");
  write(phone, "tasks", [T("phone"), T("shared")]);
  write(pc, "tasks", [T("pc"), T("shared")]);
  await sync(pc);
  await sync(phone);
  await sync(pc);
  assert.equal(ids(pc), "pc,phone,shared");
  assert.equal(ids(phone), "pc,phone,shared");
});

test("a write that lands between reading and writing is not lost", async () => {
  const [pc, phone] = await twoDevices("u2");
  write(pc, "tasks", [T("pc"), T("shared")]);
  beforeWrite = () => put({ key: "lifeos:tasks", value: JSON.stringify([T("phone"), T("shared")]) });
  await sync(pc);
  await sync(phone);
  assert.equal(ids(pc), "pc,phone,shared");
  assert.equal(ids(phone), "pc,phone,shared");
});

test("a deleted item does not come back when the other device was offline", async () => {
  const [pc, phone] = await twoDevices("u3");
  write(phone, "tasks", [T("phone"), T("shared")]);
  write(pc, "tasks", []);
  await sync(pc);
  await sync(phone);
  await sync(pc);
  assert.equal(ids(pc), "phone");
  assert.equal(ids(phone), "phone");
});

test("first use on two devices at once keeps both lists", async () => {
  uid = "u4";
  const [pc, phone] = [new Storage(), new Storage()];
  write(pc, "tasks", [T("pc")]);
  write(phone, "tasks", [T("phone")]);
  await sync(pc);
  await sync(phone);
  await sync(pc);
  assert.equal(ids(pc), "pc,phone");
});

test("nothing is sent again once both devices agree", async () => {
  const [pc, phone] = await twoDevices("u5");
  write(phone, "tasks", [T("phone"), T("shared")]);
  await sync(phone);
  await sync(pc);
  const before = server.get("u5|lifeos:tasks")!.updated_at;
  await sync(phone);
  await sync(pc);
  assert.equal(server.get("u5|lifeos:tasks")!.updated_at, before);
});

test("the next account on a browser neither sees nor uploads the last one's entries", async () => {
  const shared = new Storage();
  uid = "alice";
  on(shared, () => claimDevice("alice"));
  write(shared, "journal", { d: { morning: "private", evening: "", gratitude: "" } });

  uid = "bob";
  on(shared, () => claimDevice("bob"));
  assert.equal(read(shared, "journal"), null);
  await sync(shared, "bob");
  assert.equal([...server.values()].filter((r) => r.user_id === "bob").length, 0);
  write(shared, "tasks", [T("bobs")]);

  uid = "alice";
  on(shared, () => claimDevice("alice"));
  assert.equal(read(shared, "journal").d.morning, "private");
  assert.equal(read(shared, "tasks"), null);
  await sync(shared, "alice");
  assert.match(server.get("alice|lifeos:journal")!.value!, /private/);
});

test("removing entries at sign-out leaves none behind, and they return on sign-in", async () => {
  uid = "carol";
  const pc = new Storage();
  on(pc, () => claimDevice("carol"));
  write(pc, "tasks", [T("one")]);
  await sync(pc);
  on(pc, () => clearDevice());
  assert.deepEqual([...pc.map.keys()], []);
  on(pc, () => claimDevice("carol"));
  await sync(pc);
  assert.equal(ids(pc), "one");
});

test("what a guest wrote joins the account they sign in to, and nothing of either is lost", async () => {
  uid = "dana";
  const pc = new Storage();
  on(pc, () => claimDevice("dana"));
  write(pc, "tasks", [T("mine")]);
  write(pc, "theme", "bodleian");
  await sync(pc);
  // signed out, entries left here; then someone starts without an account
  on(pc, () => claimDevice("guest"));
  assert.equal(read(pc, "tasks"), null);
  write(pc, "tasks", [T("typed")]);
  write(pc, "theme", "old-money");
  write(pc, "reading", [{ id: "r", title: "Torts" }]);
  write(pc, "habits", []);
  on(pc, () => adoptGuest("dana"));
  assert.equal(ids(pc), "mine,typed");
  assert.equal(read(pc, "theme"), "bodleian");
  await sync(pc);
  assert.match(server.get("dana|lifeos:tasks")!.value!, /typed/);
  assert.match(server.get("dana|lifeos:tasks")!.value!, /mine/);
  assert.match(server.get("dana|lifeos:reading")!.value!, /Torts/);
  assert.equal([...pc.map.keys()].some((k) => k.startsWith("lifeos-kept:")), false);
});

test("a guest who makes a new account takes everything along, and another device's entries stay", async () => {
  uid = "eve";
  const phone = new Storage();
  on(phone, () => claimDevice("eve"));
  write(phone, "tasks", [T("phone")]);
  await sync(phone);
  const pc = new Storage();
  on(pc, () => claimDevice("guest"));
  write(pc, "tasks", [T("typed")]);
  on(pc, () => adoptGuest("eve"));
  assert.equal(ids(pc), "typed");
  await sync(pc);
  assert.equal(ids(pc), "phone,typed");
  await sync(phone);
  assert.equal(ids(phone), "phone,typed");
});
