import { useLocalStorage } from "@/hooks/useLocalStorage";
import { uid } from "@/lib/utils";

/** A jotted thought. Kept under `lifeos:notes`, where the old Commonplace section stored them. */
export interface Jotting {
  id: string;
  text: string;
  createdAt: string;
  pinned: boolean;
}


/** Stands in for a page id when the notebook shows the inbox */
export const INBOX = "inbox";

export function useInbox() {
  const [items, setItems] = useLocalStorage<Jotting[]>("notes", []);
  const add = (text: string) => setItems((all) => [{ id: uid(), text: text.trim(), createdAt: new Date().toISOString(), pinned: false }, ...all]);
  return { items, setItems, add };
}
