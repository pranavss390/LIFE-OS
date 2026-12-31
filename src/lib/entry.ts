import { AUTH_KEY, CLOUD } from "@/lib/supabaseKeys";

/** Set on a device whose owner is using Sepra without an account. */
export const GUEST_KEY = "lifeos-device:guest";
/** Links that belong to the app itself, even for someone who has never been here: signing in, unlocking Pro, DigiCampus. */
const INSIDE = "^#(signin|mint|access_token|error|redeem=|digicampus)";

// Also remembered here, for a browser that won't store anything: the paper still opens, for this visit.
let guestNow = false;
export function isGuest() {
  try {
    return guestNow || localStorage.getItem(GUEST_KEY) === "1";
  } catch {
    return guestNow;
  }
}
export function setGuest(on: boolean) {
  guestNow = on;
  try {
    if (on) localStorage.setItem(GUEST_KEY, "1");
    else localStorage.removeItem(GUEST_KEY);
  } catch {}
}

/** Whether to open the reader's own paper, or the front door. Without accounts there is no door. */
export function belongsInside() {
  if (!CLOUD) return true;
  try {
    return !!localStorage.getItem(AUTH_KEY) || isGuest() || new RegExp(INSIDE).test(window.location.hash);
  } catch {
    return false;
  }
}
export const SIGN_IN = "#signin";
const MOVE = "sepra-entry";
const move = (inside: boolean) => window.dispatchEvent(new CustomEvent<boolean>(MOVE, { detail: inside }));

let firstLine = "";
/** Open the paper without an account, with the line typed at the front door in it. */
export function enterAsGuest(line: string) {
  firstLine = line.trim();
  setGuest(true);
  move(true);
}
export function takeFirstLine() {
  const line = firstLine;
  firstLine = "";
  return line;
}
/** Signed out, and not using Sepra without an account: back to the front door. */
export const leaveApp = () => move(false);
export function onMove(f: (inside: boolean) => void) {
  const g = (e: Event) => f((e as CustomEvent<boolean>).detail);
  window.addEventListener(MOVE, g);
  return () => window.removeEventListener(MOVE, g);
}

/** The same question, answered before the first paint so neither page flashes past the other. */
export const entryScript = CLOUD
  ? `try{if(localStorage.getItem("${AUTH_KEY}")||localStorage.getItem("${GUEST_KEY}")==="1"||/${INSIDE}/.test(location.hash))document.documentElement.dataset.inside=""}catch(e){}`
  : `document.documentElement.dataset.inside=""`;
