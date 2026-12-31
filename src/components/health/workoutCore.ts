/** The shape of the training log, apart from its page. */
export const SPLITS = ["Push", "Pull", "Legs", "Upper", "Lower", "Conditioning", "Rest"] as const;
export type Split = (typeof SPLITS)[number];

export interface Exercise {
  id: string;
  name: string;
  sets: number;
  reps: number;
  weight: number;
}
export interface Session {
  date: string;
  split: Split;
  exercises: Exercise[];
}

export const DEFAULT_PLAN: Split[] = ["Rest", "Push", "Pull", "Legs", "Upper", "Lower", "Conditioning"];
