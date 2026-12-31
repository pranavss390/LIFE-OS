/** How a meditation starts, apart from its page. */
export type Guide = "silent" | "box" | "478";
export interface MeditationPrefs {
  minutes: number;
  guide: Guide;
}
export const MEDITATION_DEFAULTS: MeditationPrefs = { minutes: 10, guide: "box" };
