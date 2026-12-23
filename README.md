# Sepra OS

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
| **I · Command** `#command` | Overview (today across all chapters) · Schedule + balance · Priorities + reminders (push + webhook) · College Mail (Gmail summaries + schedule suggestions) |
| **II · Studies** `#studies` | Cases & Authorities · Reading List · Flashcards (Leitner boxes, flip cards) · Pomodoro + 14-day ledger |
| **III · Health** `#health` | Training split + honours board (PRs, est. 1RM, volume) · Daily (disciplines + water) · Metrics |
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

## Look: The Broadsheet

Sepra OS is set like a private morning newspaper: a blackletter nameplate, ruled columns and a front page for each chapter (`src/components/layout/FrontPage.tsx`).

**Editions.** Five paper-and-ink editions, chosen from Edition and light in the account menu: Newsprint (free), Sepia, Salmon, Blue ink and Mono (Pro). Each has a day (light) and a night (dark) version; Auto follows the device. All colours are CSS variables built in `src/lib/themes.ts`; Tailwind classes such as `bg-gold/20` read them (`obsidian` = paper, `parchment` = ink, `gold` = accent ink).

| Newsprint | Paper | Ink | Accent |
|---|---|---|---|
| Day | `#ECE7DB` | `#151311` | `#C4311D` |
| Night | `#131210` | `#ECE5D4` | `#EC5A43` |

**Type.** UnifrakturMaguntia (nameplate), Newsreader (headlines and body), Archivo Narrow (labels and controls), IBM Plex Mono (keys), via `next/font/google`.

**Motion.** Lenis smooth scroll, headlines that rise word by word, and press photos that unmask and drift. All of it switches off with the system's reduced-motion setting.

**Icon and emails.** `public/icon.svg` (blackletter S on newsprint) and the PNGs made from it; `public/email-nameplate.png` heads the reminder email in `supabase/reminders.sql` and the sign-in email in `supabase/email-templates/magic-link.html`.

## Reminders

- **Alert** is a browser notification shown through the service worker (`public/sw.js`), so it also works on Android. Enable it from the ⚙ in the Reminders panel.
- **Webhook** POSTs `{ source, text, content, reminder }`, which Slack and Discord incoming webhooks accept as-is; ntfy, Zapier and n8n work too.
- The in-browser checker runs every 15 s while a Sepra OS tab is open. With every tab closed, reminders arrive by email and, once switched on, as alerts (see *Alerts with the site closed* below).

## Next steps

- Move persistence behind a small repository layer (e.g. Supabase/Postgres or SQLite + server actions), keeping `useLocalStorage` as an offline cache.

## Pro passes (redeem codes)

Free: Overview, Schedule, Priorities, Notes and its inbox (Jot, on every page), Case Briefs, Reading List, Training, Hydration, Meditate, Journal, the Newsprint edition, backups.
Pro: Reminders, Flashcards, Authorities (inside Cases & Authorities), Pomodoro, Disciplines, Metrics, Check-in, Memento Mori, and the other four themes.

- **Mint a code:** open `yourdomain.com/#mint` on your own device, paste your mint key (`secrets/mint-key.txt`), enter a name and length, press *Strike code*, then copy the ready-made message and send it.
- **Redeem:** the friend opens the link, or taps *Unlock Pro* and pastes the code. The site must be on https.
- **Codes** are signed (ECDSA P-256). Each one carries a name and a last valid day, and can't be forged or edited without the mint key. There is no revocation; codes simply end on their date.
- **Rotate the key:** `node scripts/generate-mint-key.mjs`, then rebuild and redeploy. Every existing code stops working.
- **Contact line** shown to free users: `PRO_CONTACT` in `src/lib/pro.ts`.
- **Never** deploy or commit the `secrets/` folder.

## Email login and Pro on accounts (Supabase)

Optional. When the two Supabase settings below are present, Sepra OS asks everyone to sign in with their email (a 6-digit code or a login link, no password), and Pro is tied to their account. Everything users write still stays on their own device; Supabase only holds their email and Pro pass. Without the settings, the site works offline exactly as described above.

1. Create a free project at supabase.com.
2. **SQL Editor:** paste and run `supabase/schema.sql`. Then make yourself the owner by running, with your own email:
   `insert into public.admins (email) values ('you@example.com');`
3. **Authentication → URL Configuration:** set *Site URL* to `https://yourdomain.com`, and add `https://yourdomain.com/**` and your `*.vercel.app` address under *Redirect URLs*.
4. **Authentication → Emails → Magic Link:** paste `supabase/email-templates/magic-link.html` as the template. It shows the code people can type in, next to the link.
5. **Sending emails:** Supabase's built-in email sender is only for testing (it sends very few emails, and only to your own team's addresses). Under *Authentication → Emails → SMTP Settings*, connect a sender such as Resend (free tier), Brevo or Gmail.
6. **Project Settings → API:** copy the *Project URL* and the *anon / publishable key* into Vercel → *Settings → Environment Variables* as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (see `.env.example`), then redeploy.

Owner tools are at `yourdomain.com/#mint`, available only to emails in the `admins` table:
- **Make a code:** a single-use `LOS-XXXX-XXXX` code; whoever redeems it first gets Pro on their account.
- **Grant to email:** gives Pro to an email directly.
- **Members:** extend passes by a month, or cancel and restore them.

Owners don't get Pro automatically; grant it to your own email if you want it.

### Signing in with a password

The sign-in screen offers both ways:

- **Email code** (default): no password needed.
- **Use a password instead**: email + password.
  - *New here? Create an account with a password* sends a one-time code to confirm the email address.
  - *Forgot password?* switches to an email code. Once signed in, **Set or change password** in the account menu sets a new one.

Anyone who signed up with a code can add a password the same way, from the account menu. Passwords must be at least 8 characters, and Supabase emails the user whenever their password changes.

## Pro sync (across devices)

Pro members' data is copied to their own account, so it follows them to any phone or computer.

- **What syncs:** everything stored under `lifeos:*` (notes, tasks, term dates, habits, reminders, settings). Device-only items (the Pro licence cache, last-backup time) stay put.
- **How:** every change is saved on the device first, then uploaded a couple of seconds later. Other devices pull changes when opened, on focus and every 30 seconds. Lists and day-by-day entries are merged item by item (`src/lib/merge.ts`), so additions, ticks and deletions from two devices are all kept; if both change the same field of the same item, the later change wins. An upload only replaces the copy it was based on, so near-simultaneous edits merge instead of overwriting. A new device takes what is already in the account.
- **Offline:** changes wait on the device and upload when the connection is back. After one signed-in visit the site itself also opens offline (`public/sw.js`); a new version always loads first when there is a connection.
- **Signing out:** once everything is uploaded, sign-out offers to remove the entries from this browser. Entries that stay are set aside for that account (`src/lib/deviceOwner.ts`), so the next person to sign in neither sees nor uploads them.
- **Safety net:** each device keeps a fingerprint of every key as last synced (`lifeos-sync:base`), so a change that was never noted is still found on the next load and uploaded. Untouched pages never save their defaults, so they can't replace real data.
- **Where:** table `public.user_data` (`supabase/sync.sql`). Row-level security lets an account read and write only its own rows, and only while its Pro pass is active. 50 MB per account.
- **Status:** the account menu in the top bar shows the state and has a *Sync now* button. Free accounts see it locked.
- **Not encrypted:** data is stored in plain form (protected by account access rules), so the project owner can technically read it in the Supabase dashboard.

## AI assistants (free, bring your own key)

Two assistants, each on its own service and key so each has its own free daily allowance. Keys are pasted by each user, saved only in their browser (`lifeos-ai:*`: never synced, never in backups) and used straight from the browser. Nothing goes through the site's own server.

- **General assistant** (sparkle button, bottom-right). Runs on Groq by default (OpenRouter or DeepSeek can be chosen). Every message carries the schedule, tasks, term dates, upcoming reminders and attendance figures. Anything else (notes, cases, flashcards, journal, workouts, the mail summary and so on) is read, and sent to the chosen service, only when a question needs it. It can add and change items in every section from plain instructions, and asks before it deletes or writes over anything. Attendance and College Mail are read-only; AI keys and Pro codes are out of its reach. Sections are described once in `src/lib/aiSite.ts`, so a new one is added there. If one model's daily allowance runs out, the next model is tried.
- **Make notes** (Gemini; reads whole PDFs). In **Notes**, the *Make notes* button on a page takes a PDF or pasted text and makes a new page (or adds to the current one) in one of three ways: **FIRAC** (Facts, Issue, Rule, Application, Conclusion), **Summary**, or a **Custom** prompt. A *Fast / More careful* choice trades speed for depth. In **Studies → Case Briefs**, each brief has *Fill from PDF or text*, which writes short bullets straight into the Facts, Issue, Holding and Reasoning blocks (the blocks grow to fit their text). Gemini models are discovered from the key and tried in turn when one's allowance is spent.

## Planner, record and study rooms

- **Command → Today / Week / Term.** *Today* shows any date with its weekday and lets you tick blocks off. *Week* shows seven dated days; blocks can repeat on chosen weekdays (a class timetable), every day, or sit on one date. *Term* is the long-term planner (exams, windows, on-call). *Import timetable* (Gemini, free key) reads a photo, PDF or pasted text of your classes into the week; the assistant can also add or move blocks by day.
- **The record** is part of Schedule. Time counts only when a block is ticked. *Day* shows done against planned and asks about blocks that passed unticked; *Week* opens with the hours done, where they went and what stands out (worked out on the device, no AI). Priorities, focus sessions, disciplines, training, meditation, the journal and things logged by hand are listed beside it, but don't add to the hours.
- **Studies → Pomodoro → Together** (Pro). Study rooms with a live list of who is in each room and video beside the timer: **The Library** is an in-page Jitsi room (8x8 JaaS, no login), **Exam Season** is a shared Google Meet link, **Night Owls** is an in-page Daily room, and **Privè** is an in-page Jitsi room opened with a code the owner sets in the Mint (stored hashed, checked on the server, wrong guesses throttled). Private code rooms share any call link. Run `supabase/study.sql` once for the tables and functions, and deploy `supabase/functions/jaas-token` (secrets: `JAAS_PRIVATE_KEY`, `JAAS_APP_ID`, `JAAS_KID`, `JAAS_ROOM`). Rooms hold only a display name and a focus/break status.

Notes for owners: free-tier limits change often (see each provider's page). On free tiers the provider may use what is sent to improve its products, and the dialogs say so. Reminders created by the assistant need Pro, like the Reminders panel in Priorities.

## Reminders by email

Each reminder has a lead time (at the time, 5/10/15/30 min, 1 hour, 1 day before, or a custom number of minutes) and any mix of **Alert** (browser notification while a tab is open), **Email** and **Webhook**.

Email reminders work even when the site is closed: the app copies just that reminder (title, note, time) to the Supabase `reminders` table, and a database job runs every minute and sends due ones through Resend. Set up with `supabase/reminders.sql`, plus a Resend sending key saved in Supabase Vault as `resend_key`. Reminders without Email never leave the device.

## Alerts with the site closed (Web Push)

Optional, needs the Supabase setup above. In **Reminders → ⚙ → Alerts with the site closed**, each person switches it on per device. From then on, reminders with **Alert** on (including Term dates and ones the assistant sets) also arrive as notifications with every Sepra OS tab closed, on every device they switched on. A **Test** button sends one straight away. On iPhone and iPad this only works after *Share → Add to Home Screen*, opened from the Home Screen icon.

How it works: the device's push address goes to `public.push_subscriptions`, the reminder (title, note, time) goes to `public.reminders` with `send_push`, and the same 1-minute database timer that sends emails asks the `send-push` Edge Function to deliver it. If a tab is open too, the two alerts share a tag, so you see one.

Setup, once:

1. `node scripts/generate-vapid-keys.mjs`. It prints two values and saves them in `secrets/vapid.json` (never commit it). Make the pair once: a new pair means everyone has to switch alerts off and on again.
2. Add `NEXT_PUBLIC_VAPID_PUBLIC_KEY` to Vercel (and `.env.local`), then redeploy. Without it the switch doesn't appear.
3. Deploy the function and its secrets (Supabase CLI):
   ```bash
   supabase functions deploy send-push --no-verify-jwt
   supabase secrets set VAPID_KEYS='…printed by step 1…' VAPID_SUBJECT='mailto:you@example.com' PUSH_SECRET='a-long-random-string'
   ```
4. Re-run `supabase/reminders.sql` in the SQL Editor (safe to repeat), then tell the timer where the function is:
   ```sql
   select vault.create_secret('https://YOUR-PROJECT.supabase.co/functions/v1/send-push', 'push_url');
   select vault.create_secret('a-long-random-string', 'push_secret');  -- same as PUSH_SECRET
   ```

## College Mail (Gmail)

**Command → College Mail** connects a college Google account, reads the last few days of mail (read-only), summarises it with your own AI key (Gemini, or the assistant's key) and lists the schedule changes the mail asks for: a class cancelled, moved or added, or an exam, deadline or break. Nothing changes until you press **Apply** on a suggestion. Cancelling a weekly class skips it on that one date; moving it skips the usual slot and adds a one-off block on the new day.

In **Command › Settings → College mail**, set your **section** (and optionally year, batch or electives). Mail meant for other sections is hidden (a "Show N for others" link brings it back) and never touches your schedule. With **auto-add** on (the default), extra, moved and cancelled classes from your own mail go straight into the schedule on each check, each with **Undo**; exams and deadlines still wait for Apply. An undone change isn't re-added on the next check.

Privacy: it all runs in the browser. Google's sign-in gives the page a one-hour, read-only token that is kept in memory only; mail goes from Gmail to the page and then to your AI provider, never to Sepra's servers. Summaries are saved under `lifeos-gmail:*`, which isn't synced or included in backups. The disconnect button revokes the token and clears them.

Setup, once (Google Cloud, free):

1. [console.cloud.google.com](https://console.cloud.google.com) → create a project → *APIs & Services → Library* → enable **Gmail API**.
2. *Google Auth Platform → Branding*: app name and support email. *Audience*: User type **External**, keep publishing status **Testing**, and add every Google account that will use it under **Test users** (up to 100, including college accounts).
3. *Data Access → Add scope*: `https://www.googleapis.com/auth/gmail.readonly`.
4. *Clients → Create client → Web application*. Under **Authorized JavaScript origins** add the site's address (e.g. `https://your-site.vercel.app`) and `http://localhost:3000`. No redirect URI is needed.
5. Sepra's client ID (for https://sepra.in) is built into `src/lib/gmail.ts`. For another deployment, set `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in Vercel to override it, and add that site's address to the client's origins.

Things to know:

- `gmail.readonly` is a *restricted* scope. In Testing mode Google shows an "unverified app" screen (click *Advanced → Go to …*) and only listed test users can connect. Opening it to anyone needs Google's verification plus a yearly third-party security assessment (CASA).
- A college Google Workspace admin can block outside apps. If sign-in says access is blocked, ask IT to allow the client ID, or forward college mail to a personal Gmail and connect that.
- Sign-in lasts about an hour; **Check again** after that asks Google again (usually one click).

## Security settings

- **Headers:** `next.config.mjs` sends a Content Security Policy and the usual security headers on every page. The static build writes the same headers to `artifact/_headers` (Netlify and Cloudflare Pages read it; other hosts need them copied in). Before adding a new in-page video provider, add its host to `frame-src` there.
- **Supabase → Authentication**, set once by hand: *Confirm email* on, *Secure email change* on, *Secure password change* on (the password dialog then asks for an emailed code when the sign-in is over a day old), minimum password length 8, email OTP expiry 600 seconds, sensible rate limits, and CAPTCHA on sign-up and sign-in. Admin and Pro checks trust the signed-in email, so *Confirm email* must stay on.
- **Private rooms:** each account may look up 20 different private rooms per 15 minutes, and new room and Privè codes need 8 characters. Re-run `supabase/study.sql` after updating.

## The Term Ahead (Command → Overview)

Below *The Day So Far* sits the long view of the trimester:

- **Term dates.** Set the name, start and end with the sliders icon. A bar shows how much of the term has gone, the week you are in and the days left.
- **Timeline.** Every date on one strip, with a line for today. Submission windows and breaks show as ranges.
- **Dates to keep.** Exams, submission windows (opens → closes, with a deadline time), on-call days, class tests, breaks and anything else. Each shows a countdown, such as "in 3 days" or "open · closes in 8 days". Past dates fold away.
- **Reminders (Pro).** At the end of each date's form: on the day, or 1, 2, 3 or 7 days before. Choose a browser **Alert**, an **Email**, or both. Email needs you to be signed in. The reminder goes off at the date's time, or at 9 am if it has none; for a submission window it counts back from the closing day. These reminders also appear in Command → Reminders, and deleting a date removes its reminder.

Browser alerts now go off on any page of the site, not only while the Reminders panel is open. Emails are still sent by the server with every tab closed.

## Notes

The **Notes** chapter is a notebook organised by course → page → sub-page, with a TipTap editor:
- **Blocks:** headings, bullet / numbered / to-do lists, toggles, quotes, callouts (note, warning, exam tip, key case), code, tables, dividers, and a lecture-notes template. Use the toolbar, type `/`, or use Markdown shortcuts (`# `, `- `, `1. `, `[] `, `>> ` for a toggle, `> `, ```` ``` ````, `---`).
- **Formatting:** select text for bold, italic, underline, strikethrough, highlight, inline code and links.
- **Linking:** type `[[` to link another page. Each page lists the pages that link to it.
- **Finding:** search across all notes, pin pages, jump with Ctrl/⌘+K.
- **Shortcuts:** a cheat-sheet sits under Pinned. "Customise shortcuts" lets each person set their own key combinations (stored in `lifeos:notes-shortcuts`).
- **Export:** a page or a whole course as Markdown (links become `[[Obsidian links]]`).

Notes are stored on the device (`lifeos:notes-*` keys), so they're included in backups.
