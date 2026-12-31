/** Example entries for the locked sections, dated around today so each page looks lived in. */
import { lastNDays } from "@/lib/utils";

export function examples(): Record<string, unknown> {
  const days = lastNDays(14);
  const byDay = (n: number[]) => Object.fromEntries(days.map((d, i) => [d, n[i % n.length]]).filter(([, v]) => v));
  const soon = (d: number, h: number) => {
    const t = new Date();
    t.setDate(t.getDate() + d);
    t.setHours(h, 0, 0, 0);
    return t.toISOString();
  };
  const was = (ago: number, h: number) => soon(-ago, h);
  const card = (id: string, deck: string, front: string, back: string, box: number) => ({ id, deck, front, back, box });
  const mood = (ago: number, m: number, focus: number, energy: number, note = "") => ({ id: `m${ago}`, at: was(ago, 9), mood: m, focus, energy, note });
  const reminder = (id: string, title: string, dueAt: string, lead: number) => ({ id, title, note: "", dueAt, channel: "push", repeat: "none", fired: false, lead, alert: true });
  return {
    flashcards: [
      card("1", "Contracts", "When does silence amount to acceptance?", "Almost never. The offeror cannot make silence bind the other side.", 1),
      card("2", "Contracts", "What is an invitation to treat?", "An invitation to make an offer, such as goods on a shelf.", 3),
      card("3", "Torts", "The three parts of negligence", "A duty of care, a breach of it, and damage caused by the breach.", 2),
      card("4", "Torts", "Volenti non fit injuria", "No wrong is done to one who consents.", 5),
      card("5", "Constitution", "What did Kesavananda Bharati decide?", "Parliament cannot amend away the basic structure of the Constitution.", 4),
    ],
    "pomodoro-log": byDay([2, 4, 0, 3, 5, 2, 1, 4, 3, 0, 6, 2, 3, 2]),
    habits: [
      { id: "h1", name: "Read before the phone" },
      { id: "h2", name: "Walk 20 minutes" },
      { id: "h3", name: "In bed by eleven" },
    ],
    "habit-checks": Object.fromEntries(days.map((d, i) => [d, ["h1", "h2", "h3"].filter((_, n) => (i * 3 + n * 2) % 5 > 0)])),
    metrics: [72.4, 72.1, 72.2, 71.8, 71.6, 71.7, 71.2].map((weight, i) => ({ date: days[i * 2], weight, bodyFat: 18.4 - i * 0.2, rhr: [64, 63, 63, 61, 60, 61, 59][i], sleep: [6.5, 7, 7.5, 6, 7.5, 8, 7.5][i] })),
    checkins: [mood(0, 4, 4, 3, "Finished the memorial early."), mood(1, 3, 3, 3), mood(2, 2, 2, 2, "Slept badly."), mood(3, 4, 5, 4), mood(4, 5, 4, 4, "Long walk before class."), mood(5, 3, 4, 3), mood(6, 3, 3, 4)],
    reminders: [reminder("a", "Submit the moot memorial", soon(1, 17), 60), reminder("b", "Call the registrar", soon(2, 11), 0), reminder("c", "Return library books", soon(4, 16), 1440)],
    "memento-birth": "2005-06-01",
  };
}
