# Life OS

A personal operating system for study, body and mind — Next.js (App Router), Tailwind CSS, Framer Motion and Lucide icons, dressed in a dark-academia palette.

```bash
npm install
npm run dev      # http://localhost:3000
```

All data lives in `localStorage` under `lifeos:*` keys, so everything is interactive straight away with no backend.

## Chapters & sections

One page with two rows of tabs: the four chapters in the sticky top bar, and each chapter's sections beneath its painted banner. Every view has its own link, e.g. `#studies-flashcards`.

| Chapter | Sections |
|---|---|
| **I · Command** `#command` | Overview (today across all chapters) · Schedule + balance · Priorities · Commonplace notes · Reminders (push + webhook) |
| **II · Studies** `#studies` | Case Briefs · Reading List · Flashcards (Leitner boxes, flip cards) · Authorities · Pomodoro + 14-day ledger |
| **III · Health** `#health` | Training split + honours board (PRs, est. 1RM, volume) · Disciplines · Hydration · Metrics |
| **IV · Mind** `#mind` | Meditate (breathing orb, painted ambience cards) + practice history · Stoic Journal · Check-in · Memento Mori (life in weeks) |

Each chapter has an SVG painting (`src/components/art/Scenes.tsx`) and rotating quotes (`src/lib/quotes.ts`). Sections are wired up in `src/lib/chapters.tsx`.

## Structure

```
src/
  app/                 layout (fonts, theme boot script) and the single page
  components/
    layout/            Shell, TopNav + ModuleTabs, Hero (scroll-fade banner), ThemePicker
    art/Scenes.tsx     the four chapter paintings, coloured by the active theme
    ui/                Panel, QuoteRotator, MiniBars, ProgressBar, Ring, Segmented, Sparkline, Empty
    command|studies|health|mind/   feature modules
  hooks/               useLocalStorage, useHashRoute, useNow
  lib/                 chapters, themes, quotes, notifications, audio, utils
scripts/build-artifact.mjs   static single-file build with relative paths (npm run build:artifact)
```

## Themes

Five themes, chosen from the palette button in the top bar (Old Money, Bodleian, Paddock, Ink & Claret, Marble Hall). All colours are CSS variables defined in `src/lib/themes.ts`; Tailwind classes such as `bg-gold/20` read them. Old Money uses your original palette:

| Token | Hex |
|---|---|
| `obsidian` | `#0D0F0E` |
| `oxblood` / `oxblood-700` | `#5C1A1B` / `#802426` |
| `racing` / `racing-700` | `#143326` / `#1E4D3B` |
| `parchment` | `#E5DEC9` |
| `gold` | `#B89F5D` |

Fonts: Playfair Display (headings), Cormorant Garamond (italic/serif body), Inter (UI & data) — via `next/font/google`.

## Reminders

- **Push** uses the browser Notification API — enable it from the ⚙ in the Reminders panel.
- **Webhook** POSTs `{ source, text, content, reminder }`, which Slack and Discord incoming webhooks accept as-is; ntfy, Zapier and n8n work too.
- The scheduler checks every 15 s while a Life OS tab is open. For delivery with the tab closed, the next step is a service worker + Web Push subscription and a small server-side scheduler; `src/lib/notifications.ts` is the single place to change.

## Next steps

- Move persistence behind a small repository layer (e.g. Supabase/Postgres or SQLite + server actions), keeping `useLocalStorage` as an offline cache.
- Service worker + Web Push for closed-tab reminders; PWA manifest.
- Export/import of all `lifeos:*` data as JSON.

## Pro passes (redeem codes)

Free: Overview, Schedule, Priorities, Notes, Case Briefs, Reading List, Training, Hydration, Meditate, Journal, the Old Money theme, backups.
Pro: Reminders, Flashcards, Authorities, Pomodoro, Disciplines, Metrics, Check-in, Memento Mori, and the other four themes.

- **Mint a code:** open `yourdomain.com/#mint` on your own device, paste your mint key (`secrets/mint-key.txt`), enter a name and length, press *Strike code*, then copy the ready-made message and send it.
- **Redeem:** the friend opens the link, or taps *Unlock Pro* and pastes the code. The site must be on https.
- **Codes** are signed (ECDSA P-256). Each one carries a name and a last valid day, and can't be forged or edited without the mint key. There is no revocation; codes simply end on their date.
- **Rotate the key:** `node scripts/generate-mint-key.mjs`, then rebuild and redeploy. Every existing code stops working.
- **Contact line** shown to free users: `PRO_CONTACT` in `src/lib/pro.ts`.
- **Never** deploy or commit the `secrets/` folder.
