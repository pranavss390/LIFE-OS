/** Ink drawings for sections with nothing in them yet, each with one piece in the accent colour. */
const ART = {
  shelf: {
    line: "M22 108V34H40V108M40 108V20H60V108M60 108V42H74V108M22 50H40M22 58H40M40 38H60M40 92H60M60 56H74",
    ink: "M84 108L104 36L120 41L100 108Z",
  },
  scales: {
    line: "M75 20V108M56 108H94M34 38H116M34 38L18 74M34 38L50 74M116 38L100 74M116 38L132 74M96 74C98 88 134 88 136 74Z",
    ink: "M14 74C16 88 52 88 54 74Z",
  },
  cards: {
    line: "M52 34L112 18L128 78L68 94M66 48L72 72M80 44L96 40M84 56L108 50",
    ink: "M22 48H84V108H22Z",
  },
  list: {
    line: "M36 14H106V108H36ZM48 32H58V42H48ZM48 56H58V66H48ZM48 80H58V90H48ZM68 37H94M68 61H94M68 85H86",
    ink: "M112 26L122 22L134 82L130 96L122 84Z",
  },
  day: {
    line: "M26 26H124V108H26ZM26 46H124M46 16V34M104 16V34M58 46V108M92 46V108M26 77H124",
    ink: "M58 46H92V77H58Z",
  },
  pot: {
    line: "M36 58H114V96C114 104 108 108 100 108H50C42 108 36 104 36 96ZM36 68H22M114 68H128M58 38C52 30 64 26 58 16M76 38C70 30 82 26 76 16M94 38C88 30 100 26 94 16",
    ink: "M30 48H120V58H30Z",
  },
  weights: {
    line: "M20 66H34M116 66H130M52 66H98M34 40H44V92H34ZM106 40H116V92H106Z",
    ink: "M44 28H54V104H44ZM96 28H106V104H96Z",
  },
  plant: {
    line: "M75 78V34M75 52C60 52 52 44 50 30C66 30 74 38 75 52M75 40C76 26 84 18 100 18C100 32 90 40 75 40",
    ink: "M50 78H100L94 108H56Z",
  },
  note: {
    line: "M20 36H114V108H20ZM20 36L67 76L114 36",
    ink: "M100 14H132V46H100Z",
  },
  bell: {
    line: "M75 14V24M44 88C52 80 50 66 52 50C54 34 62 24 75 24C88 24 96 34 98 50C100 66 98 80 106 88ZM22 40C22 30 26 22 32 16M128 40C128 30 124 22 118 16",
    ink: "M64 94H86C86 101 81 106 75 106C69 106 64 101 64 94Z",
  },
  weather: {
    line: "M34 92H112C124 92 130 84 130 76C130 66 122 60 112 61C108 48 96 42 84 45C76 47 70 52 68 58C56 54 46 60 45 70C34 70 26 74 26 82C26 88 30 92 34 92Z",
    ink: "M44 50C40 40 46 26 60 24C70 23 78 28 81 37C72 38 64 44 61 50C55 48 49 48 44 50Z",
  },
} as const;

export type EmptyArt = keyof typeof ART;

interface EmptyProps {
  /** The full version: a drawing, a line, and a button that starts the section off */
  art?: EmptyArt;
  title?: string;
  action?: { label: string; onClick?: () => void; href?: string };
  children?: React.ReactNode;
}

/** Nothing here yet. With `art` it invites the reader to start; without, it is one quiet line. */
export function Empty({ art, title, action, children }: EmptyProps) {
  if (!art) return <p className="py-4 text-[16px] italic text-parchment-muted">{children}</p>;
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-4 py-4">
      <svg aria-hidden viewBox="0 0 150 120" className="h-[104px] w-[130px] shrink-0 fill-none stroke-parchment [stroke-linejoin:round] [stroke-width:2]">
        <path d="M6 108H144" />
        <path d={ART[art].line} />
        <path d={ART[art].ink} className="fill-gold" />
      </svg>
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-display text-[22px] italic leading-snug">{title}</p>
        {children && <p className="mt-1 max-w-md text-[16px] leading-snug text-parchment-dim">{children}</p>}
        {action &&
          (action.href ? (
            <a href={action.href} className="btn-gold mt-4">
              {action.label}
            </a>
          ) : (
            <button type="button" className="btn-gold mt-4" onClick={action.onClick}>
              {action.label}
            </button>
          ))}
      </div>
    </div>
  );
}

/** For an empty section whose form is already on the page: put the cursor in it. */
export function focusField(label: string) {
  document.querySelector<HTMLElement>(`[aria-label="${label}"]`)?.focus();
}
