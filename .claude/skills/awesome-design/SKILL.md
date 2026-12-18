---
name: awesome-design
description: Reference library of 130+ real design systems (DESIGN.md analyses of Stripe, Linear, Vercel, Apple, Notion, Airbnb and more) with colors, type, spacing, radii and component rules. Use when picking a visual direction, borrowing a real system's tokens, or asked to make Sepra OS "feel like" a named product.
---

# Awesome Design (DESIGN.md library)

Vendored from [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) at commit `f263c872e7ca1d41581cfee762df0017ce9018cc` (MIT, see LICENSE). That repo is a collection of files, not a skill, so this SKILL.md wraps it.

## How to use
1. List what is available: `ls .claude/skills/awesome-design/references/` (one file per site, e.g. `stripe.md`, `linear.app.md`, `notion.md`).
2. Read only the one or two files that match the direction asked for. Each is 20–40 KB, so never load them all.
3. Each file opens with YAML tokens (colors, typography, rounded, spacing) and then prose rules for layout and components. Translate tokens into Tailwind theme values / CSS variables; don't copy logos, brand names or trademarked fonts.
4. Use these as references to blend, not a template to clone. Sepra OS should keep its own identity.

## Updating
`git clone --depth 1 https://github.com/VoltAgent/awesome-design-md /tmp/adm` and copy `design-md/*/DESIGN.md` to `references/<name>.md`.
