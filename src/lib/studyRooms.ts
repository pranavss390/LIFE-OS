/** The open study rooms and how each one does video. Fill in a url once its link exists. */
/** Jitsi (8x8 JaaS) account that runs the open rooms. Public: it is only an app id, no secret. */
export const JAAS_LIBRARY = "vpaas-magic-cookie-166236eecba84c6f9065a23ca45ccfb0";

export type Video = { kind: "jitsi"; appId: string; room: string; jwt?: string } | { kind: "meet"; label: string } | { kind: "link"; label: string; url: string } | { kind: "embed"; label: string; url: string };

export const PUBLIC_ROOMS: { id: string; name: string; blurb: string; video: Video }[] = [
  { id: "library", name: "The Library", blurb: "Quiet, steady focus.", video: { kind: "jitsi", appId: JAAS_LIBRARY, room: "SepraLibrary" } },
  { id: "exams", name: "Exam Season", blurb: "Revising for finals together.", video: { kind: "meet", label: "Google Meet" } },
  { id: "night", name: "Night Owls", blurb: "Late sessions, good company.", video: { kind: "embed", label: "Daily", url: "https://sepraos.daily.co/night-owls" } },
];
