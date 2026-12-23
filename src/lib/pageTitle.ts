/** The tab's title: the open section's name, or a running timer's countdown while there is one. */
let section = "";
let timer: string | null = null;
let watching = false;

const write = () => {
  const want = timer ?? section;
  if (want && document.title !== want) document.title = want;
};

export function setSectionTitle(title: string) {
  section = title;
  write();
  if (watching) return;
  watching = true;
  // On a first load Next writes the page's plain title after the section's, so put ours back.
  new MutationObserver(() => {
    if (document.title === "Sepra OS") write();
  }).observe(document.head, { childList: true, subtree: true, characterData: true });
}

export function setTimerTitle(title: string | null) {
  timer = title;
  write();
}
