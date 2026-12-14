/** The open study rooms and how each one does video. Fill in a url once its link exists. */
export type Video = { kind: "meet"; label: string } | { kind: "link"; label: string; url: string } | { kind: "embed"; label: string; url: string };

export const PUBLIC_ROOMS: { id: string; name: string; blurb: string; video: Video }[] = [
  { id: "library", name: "The Library", blurb: "Quiet, steady focus.", video: { kind: "link", label: "Discord", url: "https://discord.gg/2Cjmz8AtBt" } },
  { id: "exams", name: "Exam Season", blurb: "Revising for finals together.", video: { kind: "meet", label: "Google Meet" } },
  { id: "night", name: "Night Owls", blurb: "Late sessions, good company.", video: { kind: "embed", label: "Daily", url: "https://sepraos.daily.co/night-owls" } },
];
