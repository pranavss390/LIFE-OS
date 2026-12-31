/** The backup file: everything saved on this device, readable text only. Kept apart so the recovery screens can use it. */
export const PREFIX = "lifeos:";
/** Entries found damaged, as they were (see shape.ts). */
export const ASIDE = "lifeos-damaged:";

export function collect() {
  const data: Record<string, unknown> = {};
  const damaged: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(ASIDE)) damaged[k.slice(ASIDE.length)] = localStorage.getItem(k) ?? "";
    // API keys stay out of backup files, which tend to get shared around
    if (!k || !k.startsWith(PREFIX) || k.startsWith(PREFIX + "ai-")) continue;
    try {
      data[k.slice(PREFIX.length)] = JSON.parse(localStorage.getItem(k) ?? "null");
    } catch {
      damaged[k.slice(PREFIX.length)] ??= localStorage.getItem(k) ?? "";
    }
  }
  return { app: "sepra-os", version: 1, exportedAt: new Date().toISOString(), data, ...(Object.keys(damaged).length ? { damaged } : {}) };
}

/** Throws when the browser blocks it. */
export function downloadBackup() {
  const blob = new Blob([JSON.stringify(collect(), null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `sepra-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  try {
    localStorage.setItem(PREFIX + "last-backup", JSON.stringify(new Date().toISOString()));
  } catch {
    /* a full device can still be backed up */
  }
}
