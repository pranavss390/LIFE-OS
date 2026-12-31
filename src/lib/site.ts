/** Who and what Sepra is, for search engines: page metadata and schema.org structured data. */
export const SITE_URL = "https://sepra.in";

export const SITE_DESCRIPTION =
  "Sepra is a personal operating system laid out like a newspaper: plan your day, track classes and attendance, brief cases, take notes, train and meditate.";

export const FOUNDER_DESCRIPTION =
  "Pranav S, the founder of Sepra, is a second-year B.A. LL.B. (Hons.) student at the National Law School of India University (NLSIU), Bengaluru, a philanthropist, and a philosopher known for the Shark Fish Theory.";

const ORG_ID = `${SITE_URL}/#organization`;
const FOUNDER_ID = `${SITE_URL}/founder#person`;

const nlsiu = {
  "@type": "CollegeOrUniversity",
  name: "National Law School of India University",
  alternateName: "NLSIU",
  address: { "@type": "PostalAddress", addressLocality: "Bengaluru", addressCountry: "IN" },
};

export const founder = {
  "@type": "Person",
  "@id": FOUNDER_ID,
  name: "Pranav S",
  url: `${SITE_URL}/founder`,
  jobTitle: "Founder",
  description: FOUNDER_DESCRIPTION,
  worksFor: { "@id": ORG_ID },
  affiliation: nlsiu,
  hasOccupation: [
    { "@type": "Occupation", name: "Founder of Sepra" },
    { "@type": "Occupation", name: "Philanthropist" },
    { "@type": "Occupation", name: "Philosopher" },
  ],
  knowsAbout: ["Shark Fish Theory", "Philosophy", "Philanthropy", "Law"],
};

export const organization = {
  "@type": "Organization",
  "@id": ORG_ID,
  name: "Sepra",
  alternateName: "Sepra OS",
  url: SITE_URL,
  logo: `${SITE_URL}/icon-512.png`,
  description: SITE_DESCRIPTION,
  founder: { "@id": FOUNDER_ID },
};

export const website = {
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: "Sepra",
  alternateName: "Sepra OS",
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  publisher: { "@id": ORG_ID },
};

export const graph = (...nodes: object[]) => ({ "@context": "https://schema.org", "@graph": nodes });
