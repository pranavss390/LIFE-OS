"use client";

/**
 * Chapter paintings. Pure SVG so they ship with the app (no image hosting),
 * and every colour reads the active theme's CSS variables, so a theme change
 * repaints them too.
 */
import { motion } from "framer-motion";

const C = (name: string, a = 1) => `rgb(var(--c-${name}) / ${a})`;
const f = (name: string, a = 1) => ({ fill: C(name, a) });
const st = (name: string, a = 1) => ({ stroke: C(name, a) });

function Stop({ o, c, a = 1 }: { o: number; c: string; a?: number }) {
  return <stop offset={o} style={{ stopColor: C(c), stopOpacity: a }} />;
}

/** Deterministic pseudo-random so server and client draw the same picture */
const rnd = (i: number) => {
  const x = Math.sin(i * 999.1) * 10000;
  // Rounded so tiny Math.sin differences between server and browser can't cause a hydration mismatch
  return Math.round((x - Math.floor(x)) * 1000) / 1000;
};

function Stars({ n, w, h, seed = 1 }: { n: number; w: number; h: number; seed?: number }) {
  return (
    <g>
      {Array.from({ length: n }).map((_, i) => (
        <motion.circle
          key={i}
          cx={rnd(i + seed) * w}
          cy={rnd(i * 3 + seed) * h}
          r={rnd(i * 7 + seed) * 1.4 + 0.4}
          style={f("gold-light")}
          animate={{ opacity: [0.2, 0.9, 0.2] }}
          transition={{ duration: 3 + rnd(i) * 4, repeat: Infinity, delay: rnd(i * 5) * 4 }}
        />
      ))}
    </g>
  );
}

function Books({ x, y, w, h, seed }: { x: number; y: number; w: number; h: number; seed: number }) {
  const palette = ["oxblood-700", "racing-700", "gold-dark", "oxblood-900", "racing-900", "obsidian-600", "oxblood-500"];
  const out: React.ReactNode[] = [];
  let cx = x;
  let i = 0;
  while (cx < x + w - 6) {
    const bw = 7 + rnd(i + seed) * 10;
    const bh = h * (0.68 + rnd(i * 2 + seed) * 0.32);
    const lean = rnd(i * 9 + seed) > 0.93;
    out.push(
      <g key={i} transform={lean ? `rotate(-8 ${cx} ${y + h})` : undefined}>
        <rect x={cx} y={y + h - bh} width={bw} height={bh} rx={1} style={f(palette[Math.floor(rnd(i * 5 + seed) * palette.length)])} />
        <rect x={cx + 1.5} y={y + h - bh + 6} width={bw - 3} height={1.4} style={f("gold", 0.55)} />
        <rect x={cx + 1.5} y={y + h - 9} width={bw - 3} height={1.4} style={f("gold", 0.35)} />
      </g>,
    );
    cx += bw + (lean ? 4 : 0.8);
    i++;
  }
  return <g>{out}</g>;
}

/* ───────────── I · The study at night ───────────── */
export function StudyScene() {
  return (
    <svg viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="s1-wall" x1="0" x2="0" y1="0" y2="1">
          <Stop o={0} c="obsidian-950" />
          <Stop o={1} c="oxblood-deep" />
        </linearGradient>
        <linearGradient id="s1-sky" x1="0" x2="0" y1="0" y2="1">
          <Stop o={0} c="obsidian-950" />
          <Stop o={1} c="racing-900" />
        </linearGradient>
        <radialGradient id="s1-moon" r="0.5">
          <Stop o={0} c="gold-light" a={0.55} />
          <Stop o={1} c="gold-light" a={0} />
        </radialGradient>
        <radialGradient id="s1-candle" r="0.5">
          <Stop o={0} c="gold-light" a={0.45} />
          <Stop o={0.4} c="gold" a={0.12} />
          <Stop o={1} c="gold" a={0} />
        </radialGradient>
      </defs>
      <rect width="1200" height="420" fill="url(#s1-wall)" />
      {/* wainscot panels */}
      {Array.from({ length: 12 }).map((_, i) => (
        <rect key={i} x={i * 100 + 12} y={250} width={76} height={110} rx={3} style={{ ...st("gold", 0.08), fill: "none" }} strokeWidth={1} />
      ))}
      {/* arched window */}
      <g transform="translate(760 36)">
        <path d="M0 300 V120 A130 130 0 0 1 260 120 V300 Z" style={f("obsidian-700")} />
        <path d="M14 300 V122 A116 116 0 0 1 246 122 V300 Z" fill="url(#s1-sky)" />
        <Stars n={40} w={240} h={220} seed={3} />
        <circle cx={182} cy={96} r={70} fill="url(#s1-moon)" />
        <circle cx={182} cy={96} r={24} style={f("gold-light")} />
        <circle cx={172} cy={90} r={5} style={f("gold", 0.5)} />
        <circle cx={190} cy={104} r={3} style={f("gold", 0.45)} />
        <path d="M14 260 Q70 230 120 248 T246 236 V300 H14 Z" style={f("racing-deep")} />
        <path d="M130 6 V300 M14 170 H246" style={st("obsidian-700")} strokeWidth={8} />
        <path d="M14 300 V122 A116 116 0 0 1 246 122 V300" style={{ ...st("gold", 0.35), fill: "none" }} strokeWidth={1.5} />
      </g>
      {/* bookshelf */}
      <rect x={30} y={20} width={330} height={318} style={f("obsidian-800")} />
      {[0, 1, 2, 3].map((r) => (
        <g key={r}>
          <Books x={44} y={34 + r * 76} w={302} h={64} seed={r * 31 + 7} />
          <rect x={36} y={98 + r * 76} width={318} height={6} style={f("obsidian-600")} />
        </g>
      ))}
      <rect x={30} y={20} width={330} height={318} style={{ ...st("gold", 0.25), fill: "none" }} strokeWidth={1.5} />
      {/* candle glow */}
      <circle cx={600} cy={262} r={230} fill="url(#s1-candle)" />
      {/* desk */}
      <rect x={0} y={336} width={1200} height={84} style={f("obsidian-950")} />
      <rect x={0} y={330} width={1200} height={10} style={f("obsidian-700")} />
      <rect x={0} y={330} width={1200} height={1.5} style={f("gold", 0.35)} />
      {/* book stack */}
      <g transform="translate(420 268)">
        <rect x={0} y={44} width={140} height={18} rx={2} style={f("oxblood-700")} />
        <rect x={10} y={26} width={122} height={18} rx={2} style={f("racing-700")} />
        <rect x={4} y={8} width={128} height={18} rx={2} style={f("oxblood-900")} />
        <rect x={0} y={50} width={140} height={2} style={f("gold", 0.6)} />
        <rect x={10} y={32} width={122} height={2} style={f("gold", 0.6)} />
        <rect x={4} y={14} width={128} height={2} style={f("gold", 0.6)} />
      </g>
      {/* candle */}
      <g transform="translate(600 216)">
        <ellipse cx={0} cy={114} rx={30} ry={6} style={f("gold-dark")} />
        <rect x={-12} y={30} width={24} height={84} rx={3} style={f("parchment-dim")} />
        <path d="M-12 34 q6 10 0 22" style={{ ...st("parchment"), fill: "none" }} strokeWidth={3} />
        <motion.path
          d="M0 -6 C 10 10, 8 22, 0 28 C -8 22, -10 10, 0 -6 Z"
          style={{ ...f("gold-light"), originX: "0px", originY: "28px" }}
          animate={{ scaleY: [1, 1.12, 0.94, 1.06, 1], scaleX: [1, 0.92, 1.05, 0.96, 1] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
        />
        <path d="M0 8 C 4 16, 3 22, 0 26 C -3 22, -4 16, 0 8 Z" style={f("parchment")} />
      </g>
      {/* inkwell & quill */}
      <g transform="translate(700 290)">
        <path d="M0 46 L6 14 H38 L44 46 Z" style={f("obsidian-600")} />
        <rect x={10} y={6} width={24} height={10} rx={2} style={f("gold-dark")} />
        <path d="M24 8 C 40 -40, 80 -80, 120 -92 C 96 -60, 64 -26, 26 10 Z" style={f("parchment", 0.85)} />
        <path d="M24 8 L 116 -88" style={{ ...st("gold-dark"), fill: "none" }} strokeWidth={1.2} />
      </g>
      {/* pocket watch */}
      <g transform="translate(860 362)">
        <ellipse cx={0} cy={0} rx={34} ry={14} style={f("gold-dark")} />
        <ellipse cx={0} cy={-2} rx={28} ry={10} style={f("parchment-dim")} />
        <path d="M0 -2 L 12 -6 M0 -2 L -4 -9" style={st("obsidian-950")} strokeWidth={1.5} />
        <path d="M30 -4 C 60 -10, 90 4, 130 -2" style={{ ...st("gold"), fill: "none" }} strokeWidth={1.5} strokeDasharray="3 3" />
      </g>
    </svg>
  );
}

/* ───────────── II · The reading room ───────────── */
export function LibraryScene() {
  return (
    <svg viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="s2-bg" x1="0" x2="0" y1="0" y2="1">
          <Stop o={0} c="obsidian-900" />
          <Stop o={1} c="obsidian-950" />
        </linearGradient>
        <radialGradient id="s2-lamp" cx="0.5" cy="0" r="1">
          <Stop o={0} c="gold-light" a={0.4} />
          <Stop o={1} c="gold-light" a={0} />
        </radialGradient>
        <linearGradient id="s2-shade" x1="0" x2="0" y1="0" y2="1">
          <Stop o={0} c="racing-500" />
          <Stop o={1} c="racing-900" />
        </linearGradient>
        <linearGradient id="s2-col" x1="0" x2="1">
          <Stop o={0} c="obsidian-700" />
          <Stop o={0.5} c="obsidian-600" />
          <Stop o={1} c="obsidian-800" />
        </linearGradient>
      </defs>
      <rect width="1200" height="420" fill="url(#s2-bg)" />
      {/* tall shelves wall */}
      {[0, 1, 2, 3, 4].map((r) => (
        <g key={r}>
          <Books x={150} y={14 + r * 74} w={900} h={62} seed={r * 13 + 2} />
          <rect x={140} y={76 + r * 74} width={920} height={5} style={f("obsidian-600")} />
        </g>
      ))}
      <rect x={140} y={0} width={920} height={420} style={f("obsidian-950", 0.45)} />
      {/* columns */}
      {[40, 1060].map((x) => (
        <g key={x}>
          <rect x={x} y={30} width={100} height={390} fill="url(#s2-col)" />
          {[18, 38, 58, 78].map((dx) => (
            <rect key={dx} x={x + dx} y={46} width={3} height={360} style={f("obsidian-950", 0.5)} />
          ))}
          <rect x={x - 14} y={14} width={128} height={20} style={f("obsidian-600")} />
          <rect x={x - 14} y={14} width={128} height={1.5} style={f("gold", 0.4)} />
        </g>
      ))}
      {/* banker's lamp light */}
      <path d="M760 214 L620 420 H1000 Z" fill="url(#s2-lamp)" />
      {/* reading desk */}
      <rect x={300} y={330} width={600} height={90} style={f("obsidian-800")} />
      <rect x={300} y={330} width={600} height={2} style={f("gold", 0.4)} />
      {/* open book */}
      <g transform="translate(520 300)">
        <path d="M0 34 Q 60 14 116 30 V 40 Q 60 26 0 46 Z" style={f("parchment")} />
        <path d="M116 30 Q 172 14 232 34 V 46 Q 172 26 116 40 Z" style={f("parchment-dim")} />
        {[0, 1, 2].map((i) => (
          <g key={i} style={{ ...st("gold-dark", 0.35), fill: "none" }} strokeWidth={0.8}>
            <path d={`M 16 ${36 - i * 0.5} Q 60 ${22 + i * 3} 104 ${33 - i * 0.5}`} transform={`translate(0 ${-i * 3})`} />
            <path d={`M 128 ${33 - i * 0.5} Q 172 ${22 + i * 3} 216 ${36 - i * 0.5}`} transform={`translate(0 ${-i * 3})`} />
          </g>
        ))}
      </g>
      {/* lamp */}
      <g transform="translate(760 210)">
        <rect x={-4} y={0} width={8} height={120} style={f("gold-dark")} />
        <ellipse cx={0} cy={122} rx={34} ry={8} style={f("gold-dark")} />
        <path d="M-70 4 Q 0 -30 70 4 L 60 14 H -60 Z" fill="url(#s2-shade)" />
        <path d="M-60 14 H 60" style={st("gold-light", 0.7)} strokeWidth={2} />
      </g>
      {/* scales of justice */}
      <g transform="translate(410 120)">
        <rect x={-3} y={0} width={6} height={210} style={f("gold")} />
        <path d="M-40 210 H 40 L 30 196 H -30 Z" style={f("gold-dark")} />
        <circle cx={0} cy={-4} r={9} style={f("gold-light")} />
        <motion.g
          animate={{ rotate: [-5, 5, -5] }}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
          style={{ originX: "0px", originY: "6px" }}
        >
          <rect x={-120} y={4} width={240} height={4} rx={2} style={f("gold")} />
          {[-110, 110].map((px) => (
            <motion.g key={px} animate={{ rotate: [5, -5, 5] }} transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }} style={{ originX: `${px}px`, originY: "6px" }}>
              <path d={`M${px} 6 L ${px - 34} 86 M ${px} 6 L ${px + 34} 86`} style={st("gold-light", 0.8)} strokeWidth={1.2} />
              <path d={`M${px - 40} 86 Q ${px} 112 ${px + 40} 86 Z`} style={f("gold")} />
            </motion.g>
          ))}
        </motion.g>
      </g>
    </svg>
  );
}

/* ───────────── III · The palaestra at dawn ───────────── */
export function PalaestraScene() {
  return (
    <svg viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="s3-sky" x1="0" x2="0" y1="0" y2="1">
          <Stop o={0} c="obsidian-950" />
          <Stop o={0.55} c="oxblood-900" />
          <Stop o={0.85} c="gold-dark" />
        </linearGradient>
        <radialGradient id="s3-sun" r="0.5">
          <Stop o={0} c="gold-light" a={0.7} />
          <Stop o={1} c="gold-light" a={0} />
        </radialGradient>
      </defs>
      <rect width="1200" height="420" fill="url(#s3-sky)" />
      <Stars n={30} w={1200} h={120} seed={11} />
      <circle cx={820} cy={290} r={200} fill="url(#s3-sun)" />
      <motion.circle cx={820} cy={290} r={64} style={f("gold-light")} initial={{ cy: 320 }} animate={{ cy: 290 }} transition={{ duration: 3, ease: "easeOut" }} />
      {/* hills */}
      <path d="M0 290 Q 200 240 420 276 T 820 262 T 1200 270 V420 H0 Z" style={f("racing-900")} />
      <path d="M0 320 Q 300 290 600 316 T 1200 304 V420 H0 Z" style={f("racing-deep")} />
      {/* temple */}
      <g transform="translate(120 176)">
        <path d="M-10 40 L 200 0 L 410 40 Z" style={f("obsidian-700")} />
        <rect x={-10} y={40} width={420} height={12} style={f("obsidian-600")} />
        {Array.from({ length: 8 }).map((_, i) => (
          <g key={i}>
            <rect x={6 + i * 52} y={52} width={22} height={100} style={f("obsidian-700")} />
            <rect x={2 + i * 52} y={52} width={30} height={6} style={f("obsidian-600")} />
          </g>
        ))}
        <rect x={-20} y={152} width={440} height={10} style={f("obsidian-600")} />
        <rect x={-30} y={162} width={460} height={10} style={f("obsidian-700")} />
        <path d="M-10 40 L 200 0 L 410 40" style={{ ...st("gold", 0.5), fill: "none" }} strokeWidth={1.2} />
      </g>
      {/* track */}
      <path d="M0 400 Q 600 330 1200 400" style={{ ...st("parchment", 0.15), fill: "none" }} strokeWidth={2} />
      <path d="M0 420 Q 600 350 1200 420" style={{ ...st("parchment", 0.1), fill: "none" }} strokeWidth={2} />
      {/* barbell */}
      <g transform="translate(700 350)">
        <rect x={-10} y={-4} width={360} height={8} rx={3} style={f("parchment-dim")} />
        {[0, 330].map((x) => (
          <g key={x}>
            <rect x={x - 4} y={-46} width={22} height={92} rx={4} style={f("oxblood-700")} />
            <rect x={x + 18} y={-34} width={14} height={68} rx={3} style={f("racing-700")} />
            <rect x={x - 4} y={-46} width={22} height={2} style={f("gold", 0.6)} />
          </g>
        ))}
      </g>
      {/* laurel */}
      <g transform="translate(1060 120)" style={f("gold", 0.85)}>
        {Array.from({ length: 9 }).map((_, i) => {
          const a = (-150 + i * 18) * (Math.PI / 180);
          const x = Math.cos(a) * 60;
          const y = Math.sin(a) * 60;
          return <ellipse key={i} cx={x} cy={y} rx={14} ry={5.5} transform={`rotate(${-150 + i * 18 + 60} ${x} ${y})`} />;
        })}
        {Array.from({ length: 9 }).map((_, i) => {
          const a = (-30 - i * 18) * (Math.PI / 180);
          const x = Math.cos(a) * 60;
          const y = Math.sin(a) * 60;
          return <ellipse key={`r${i}`} cx={x} cy={y} rx={14} ry={5.5} transform={`rotate(${-30 - i * 18 - 60} ${x} ${y})`} />;
        })}
      </g>
    </svg>
  );
}

/* ───────────── IV · Still water ───────────── */
export function StillWaterScene() {
  return (
    <svg viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="s4-sky" x1="0" x2="0" y1="0" y2="1">
          <Stop o={0} c="obsidian-950" />
          <Stop o={1} c="racing-900" />
        </linearGradient>
        <linearGradient id="s4-water" x1="0" x2="0" y1="0" y2="1">
          <Stop o={0} c="racing-900" />
          <Stop o={1} c="obsidian-950" />
        </linearGradient>
        <radialGradient id="s4-moon" r="0.5">
          <Stop o={0} c="parchment" a={0.45} />
          <Stop o={1} c="parchment" a={0} />
        </radialGradient>
      </defs>
      <rect width="1200" height="420" fill="url(#s4-sky)" />
      <Stars n={70} w={1200} h={220} seed={23} />
      <circle cx={600} cy={120} r={170} fill="url(#s4-moon)" />
      <circle cx={600} cy={120} r={46} style={f("parchment")} />
      {/* mountains */}
      <path d="M0 260 L 160 150 L 260 210 L 420 110 L 560 240 L 700 170 L 860 250 L 1000 130 L 1200 240 V 280 H0 Z" style={f("obsidian-700")} />
      <path d="M0 280 L 200 200 L 330 250 L 520 190 L 680 262 L 860 210 L 1040 260 L 1200 220 V 290 H0 Z" style={f("racing-deep")} />
      {/* water */}
      <rect x={0} y={284} width={1200} height={136} fill="url(#s4-water)" />
      <ellipse cx={600} cy={330} rx={30} ry={70} style={f("parchment", 0.12)} />
      {Array.from({ length: 9 }).map((_, i) => (
        <motion.rect
          key={i}
          x={600 - (60 - i * 4)}
          y={296 + i * 12}
          width={(60 - i * 4) * 2}
          height={2}
          rx={1}
          style={f("parchment", 0.4 - i * 0.035)}
          animate={{ x: [-6, 6, -6] }}
          transition={{ duration: 5 + i, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
      {/* mist */}
      <motion.ellipse cx={300} cy={284} rx={380} ry={18} style={f("parchment", 0.06)} animate={{ cx: [260, 360, 260] }} transition={{ duration: 22, repeat: Infinity }} />
      <motion.ellipse cx={900} cy={290} rx={340} ry={14} style={f("parchment", 0.05)} animate={{ cx: [940, 840, 940] }} transition={{ duration: 26, repeat: Infinity }} />
      {/* cypress */}
      <g transform="translate(1010 140)" style={f("obsidian-950")}>
        <path d="M0 0 C 26 40, 30 100, 22 146 H -22 C -30 100, -26 40, 0 0 Z" />
        <rect x={-3} y={146} width={6} height={10} />
      </g>
      {/* cairn */}
      <g transform="translate(190 352)">
        <ellipse cx={0} cy={44} rx={74} ry={18} style={f("obsidian-950")} />
        <ellipse cx={0} cy={30} rx={60} ry={18} style={f("obsidian-600")} />
        <ellipse cx={4} cy={4} rx={44} ry={15} style={f("obsidian-700")} />
        <ellipse cx={-2} cy={-20} rx={32} ry={12} style={f("obsidian-600")} />
        <ellipse cx={2} cy={-40} rx={20} ry={9} style={f("obsidian-700")} />
        <ellipse cx={0} cy={-55} rx={11} ry={6} style={f("parchment-muted")} />
        <path d="M-60 24 Q 0 14 60 24" style={{ ...st("gold", 0.25), fill: "none" }} />
      </g>
    </svg>
  );
}
