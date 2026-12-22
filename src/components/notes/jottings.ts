import { useLocalStorage } from "@/hooks/useLocalStorage";
import { uid } from "@/lib/utils";

/** A jotted thought. Kept under `lifeos:notes`, where the old Commonplace section stored them. */
export interface Jotting {
  id: string;
  text: string;
  createdAt: string;
  pinned: boolean;
}

const SEED: Jotting[] = [
  { id: "n1", text: "Ask Prof. about the mailbox rule's application to email acceptance.", createdAt: new Date().toISOString(), pinned: true },
];

/** Stands in for a page id when the notebook shows the inbox */
export const INBOX = "inbox";

export function useInbox() {
  const [items, setItems] = useLocalStorage<Jotting[]>("notes", SEED);
  const add = (text: string) => setItems((all) => [{ id: uid(), text: text.trim(), createdAt: new Date().toISOString(), pinned: false }, ...all]);
  return { items, setItems, add };
}
