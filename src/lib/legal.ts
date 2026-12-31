/**
 * The facts the public pages need and only the owner can give. An empty one shows as a marked gap,
 * and the pages stay out of search engines until every one is filled in.
 */
export const LEGAL = {
  /** the person or company that runs Sepra */
  name: "",
  address: "",
  email: "",
  /** who answers complaints; can be the same person */
  grievance: "",
  /** the city whose courts would hear a dispute */
  city: "",
  updated: "31 December 2026",
};
export const LEGAL_READY = !!(LEGAL.name && LEGAL.address && LEGAL.email && LEGAL.grievance && LEGAL.city);
const NAMES = { name: "legal name", address: "postal address", email: "support email", grievance: "name of the grievance officer", city: "city" };
export const fact = (k: keyof typeof NAMES) => LEGAL[k] || `[${NAMES[k]}]`;
/** Drafts are for the owner to read, not for search engines. */
export const legalRobots = LEGAL_READY ? undefined : { index: false, follow: true };
