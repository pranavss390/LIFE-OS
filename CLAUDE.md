# Sepra OS (repo: life-os)

Personal OS web app: Next.js 15 App Router, React 19, TypeScript, Tailwind 3, Framer Motion, Lucide, Tiptap (notes). Single page; views are hash routes like `#studies-flashcards`.

## Where things are
- `src/lib/chapters.tsx` wires every chapter and section to its component. Start here to find a feature.
- `src/components/<chapter>/` holds feature modules: `command`, `studies`, `health`, `mind`, `notes`, `pro`, `ai`, `auth`, `sync`.
- `src/components/ui/` has shared primitives (Panel, Segmented, Ring...). Reuse them.
- `src/hooks/useLocalStorage.ts`: all data lives in localStorage under `lifeos:*` keys.
- `src/lib/themes.ts`: colours are CSS variables; use Tailwind tokens (`bg-gold/20`), not raw hex.
- `src/lib/sync.ts`, `src/lib/supabase.ts`, `supabase/*.sql`: optional Supabase login, Pro and sync.
- `src/lib/pro.ts`, `pro-key.ts`: signed Pro redeem codes. Never read or commit `secrets/`.

## Commands
- Type check (the only check; no tests or lint config): `npx tsc --noEmit`
- Dev: `npm run dev` · Static build: `npm run build:artifact`

## Working rules
- Read only the files the task needs; use `chapters.tsx` and grep to locate code before opening big files (NotesApp, TermPlanner, Auth, Pro are 450-900 lines).
- Don't read `package-lock.json`, build output or images.

# Compact instructions
Keep: files changed, decisions made, open TODOs, and the last type-check result. Drop file dumps and command output.
