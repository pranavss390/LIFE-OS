/** What the Pomodoro timer is doing right now, shared so the study room can show it. */
export type PomoStatus = "focus" | "break" | "idle";
let current: PomoStatus = "idle";
const subs = new Set<(s: PomoStatus) => void>();
export const getPomoStatus = () => current;
export function setPomoStatus(s: PomoStatus) {
  if (s === current) return;
  current = s;
  subs.forEach((f) => f(s));
}
export function onPomoStatus(f: (s: PomoStatus) => void) {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}
