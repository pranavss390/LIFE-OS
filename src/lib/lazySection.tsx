import dynamic from "next/dynamic";

type Section = () => React.JSX.Element;
const loads: (() => Promise<unknown>)[] = [];
const RELOADED = "sepra:reloaded-for-update";

/**
 * A section's code is fetched when it is first needed, so the front page opens without waiting for the
 * notebook. Right after a new version goes out, a page still open asks for files that are gone: it reloads once.
 */
export function lazySection<M>(load: () => Promise<M>, pick: (m: M) => () => React.JSX.Element | null, waiting: React.ReactNode = <div className="min-h-[70svh]" />): Section {
  const get = () =>
    load().catch((e: unknown) => {
      try {
        if (navigator.onLine && !sessionStorage.getItem(RELOADED)) {
          sessionStorage.setItem(RELOADED, "1");
          window.location.reload();
        }
      } catch {}
      throw e;
    });
  loads.push(get);
  return dynamic(() => get().then((m) => pick(m)), { ssr: false, loading: () => <>{waiting}</> }) as unknown as Section;
}

/** Fetch every section once the page is idle: later moves are instant, and all of it works with no connection. */
export async function loadAllSections() {
  await Promise.allSettled(loads.map((l) => l()));
  try {
    sessionStorage.removeItem(RELOADED);
  } catch {}
}
