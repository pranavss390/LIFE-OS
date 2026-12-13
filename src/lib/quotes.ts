export interface QuoteT {
  text: string;
  author: string;
  source?: string;
}

export const QUOTES: Record<string, QuoteT[]> = {
  command: [
    { text: "It is not that we have a short time to live, but that we waste a lot of it.", author: "Seneca", source: "On the Shortness of Life" },
    { text: "Well begun is half done.", author: "Aristotle", source: "Politics" },
    { text: "Order and simplification are the first steps toward the mastery of a subject.", author: "Thomas Mann", source: "The Magic Mountain" },
    { text: "Lost time is never found again.", author: "Benjamin Franklin", source: "Poor Richard's Almanack" },
    { text: "We are what we repeatedly do. Excellence, then, is not an act, but a habit.", author: "Will Durant", source: "on Aristotle" },
    { text: "Nulla dies sine linea — no day without a line.", author: "Pliny the Elder", source: "after Apelles" },
  ],
  notes: [
    { text: "The palest ink is better than the best memory.", author: "Chinese proverb", source: "Traditional" },
    { text: "Writing is thinking on paper.", author: "William Zinsser", source: "Writing to Learn" },
    { text: "Read, then write down what you have read, lest it slip away.", author: "Seneca", source: "Letters to Lucilius, 84" },
  ],
  studies: [
    { text: "The life of the law has not been logic: it has been experience.", author: "Oliver Wendell Holmes Jr.", source: "The Common Law" },
    { text: "Reading maketh a full man; conference a ready man; and writing an exact man.", author: "Francis Bacon", source: "Of Studies" },
    { text: "Wherever law ends, tyranny begins.", author: "John Locke", source: "Second Treatise of Government" },
    { text: "Injustice anywhere is a threat to justice everywhere.", author: "Martin Luther King Jr.", source: "Letter from Birmingham Jail" },
    { text: "Fiat justitia ruat caelum — let justice be done though the heavens fall.", author: "Legal maxim" },
    { text: "The law is reason, free from passion.", author: "Aristotle", source: "Politics" },
  ],
  health: [
    { text: "Mens sana in corpore sano — a sound mind in a sound body.", author: "Juvenal", source: "Satires X" },
    { text: "Reading is to the mind what exercise is to the body.", author: "Joseph Addison", source: "The Tatler" },
    { text: "Difficulties strengthen the mind, as labour does the body.", author: "Seneca" },
    { text: "It is a disgrace to grow old through sheer carelessness before seeing what manner of man you may become.", author: "Socrates", source: "via Xenophon, Memorabilia" },
    { text: "Take care of your body. It's the only place you have to live.", author: "Jim Rohn" },
  ],
  mind: [
    { text: "The soul becomes dyed with the colour of its thoughts.", author: "Marcus Aurelius", source: "Meditations" },
    { text: "Very little is needed to make a happy life; it is all within yourself, in your way of thinking.", author: "Marcus Aurelius", source: "Meditations" },
    { text: "All of humanity's problems stem from man's inability to sit quietly in a room alone.", author: "Blaise Pascal", source: "Pensées" },
    { text: "We suffer more often in imagination than in reality.", author: "Seneca", source: "Letters to Lucilius" },
    { text: "Nature does not hurry, yet everything is accomplished.", author: "Lao Tzu" },
    { text: "He who is everywhere is nowhere.", author: "Seneca", source: "Letters to Lucilius" },
  ],
};
