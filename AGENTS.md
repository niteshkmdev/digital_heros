# Project instructions

Custom web-to-print platform (Digital Heroes Level 2 assignment). Requirements: `PRD.md`. Plans and trackers: `Plans/` (local only, git-ignored). Design prototypes: `Design/` (local only, git-ignored).

## Workflow

Plan one section at a time. Do not write plans for later sections in advance.

1. Read `Plans/00-Master-Plan.md` and `Plans/00-Master-Tracker.md`, then the handoffs of the sections the next one depends on.
2. Check the code against those documents. If they differ, the code is the truth; correct the documents.
3. Write the plan and tracker (tasks and subtasks) for the next section only, and agree open questions before building. A plan file is never created without its tracker file (`NN-Name-Plan.md` with `NN-Name-Tracker.md`); update the tracker as work happens.
4. Keep trackers live so progress is always visible: mark a task 🟡 In progress when you start it, and ✅ Done as soon as it is verified, before starting the next one. Mark ❌ with the reason if it fails or is blocked. Update the section tracker and, when the section status changes, the master tracker. Never leave updates to the end.
5. Finish each section with a handoff in its tracker (template in the master plan), then update the decision log, later outlines and the master tracker.
6. When direction changes during a build, update the documents in the same session.
7. If `Plans/` is missing (fresh clone), use `PRD.md` as the source of truth.

## Stack

- Next.js 16 (App Router, `src/`, Turbopack), React 19, TypeScript strict
- Styling: Radix UI primitives styled with Tailwind CSS 4 and CSS Modules (rules below)
- Icons: Lucide for UI icons. Use another set (react-icons, Heroicons, Material) only for an icon Lucide lacks, such as a brand logo.
- Backend inside Next.js: route handlers in `src/app/api/v1/**/route.ts`
- Better Auth (email and password, admin plugin for roles)
- PostgreSQL hosted on Supabase, accessed with Drizzle ORM. Do not use the Supabase SDK.
- AWS S3 with presigned uploads and downloads
- Razorpay payments, SMTP email

## Rules

- All API routes live under `/api/v1/`. Better Auth is mounted at `/api/v1/auth`.
- Every route validates input with Zod and checks session, role and ownership on the server. Hiding a button is not authorization.
- Every route handler is wrapped with `handler()` from `src/server/api/handler.ts`: Zod parsing, `{ data }` or `{ error: { code, message, fields } }`, request id. Throw the helpers in `errors.ts` for expected failures.
- Server code reads environment variables only through `env([...])` in `src/server/env.ts`.
- Route handlers stay thin. Business logic lives in `src/server/services/`, so a future mobile app can reuse the API.
- Money is stored as integers in the smallest currency unit (paise). Never use floats for money.
- Prices are always calculated on the server. Never trust an amount sent by the client. Every price comes from `priceQuote()` in `src/lib/pricing/` (the browser runs the same code for the instant price); never calculate money anywhere else. Money paths (cart, checkout, reorder) use `quoteProduct()`, which reads fresh data; display reads may be cached.
- Print dimensions are stored in millimetres.
- Files never pass through the API body. The browser uploads to S3 with a presigned request, then calls the confirm route, which checks size and content before the file is `ready`. Use `uploadFile()` (`src/lib/upload.ts`) in the browser and `createServerFile()` (`src/server/services/files.ts`) for files the server makes. Rules per purpose live in `src/lib/files.ts`.
- Local S3 is RustFS in Docker (`npm run db:up`, then `npm run s3:setup`); AWS is an environment change only.
- Customers never receive production files or other customers' data.
- Print-file generation and CSV merge run on the server.
- Designs are one scene (`src/lib/design/scene.ts`, millimetres) drawn by one renderer, `buildSvg()`; the browser editor and the print engine both use it, and text is drawn as outlines from the bundled fonts in `public/fonts/` (`npm run fonts:sync`). Do not render text any other way. The server re-checks every saved design against the safe area (`checkScene()`).
- Never commit `.env`. Add every new variable to `.env.example`.
- Change the database only through Drizzle migrations: edit `src/server/db/schema/` (one file per area), run `npm run db:generate`, commit the SQL in `drizzle/`.
- App code reads the database through `db()` from `src/server/db`. Quote `"user"` and `"order"` in any raw SQL.
- Mobile-first. Every screen works at 320px width without horizontal page scroll.
- Sidebar: from 1024px it is always open at full width (it does not collapse); below 1024px it is a drawer from the left.
- Scrollbars are styled, not browser default.
- Form pages are centred in their space (single column about 820px, two-column editors about 1240px). Check wide screens (1920px), not only narrow ones.
- Comment the reason for non-obvious code; the assignment asks for a well-commented codebase.

## Styling

- Radix UI provides behaviour and accessibility; it is styled with Tailwind and CSS Modules.
- Tailwind utilities for layout, spacing and simple one-off styling.
- All CSS lives in `src/styles/`: `globals.css` (Tailwind import and `@theme` tokens), `shared/` (plain CSS imported by globals: `ui.css` base styles, `animations.css`, joined in `index.css`), `modules/components/<name>.module.css` and `modules/pages/<page>.module.css`. Do not put CSS next to components or pages. Import modules with `@/styles/modules/...`.
- CSS Modules for component and page styling with variants, Radix `data-state` selectors or anything that makes a class list hard to read. Modules read tokens as CSS variables (`var(--color-magenta)`); no `@apply`.
- Design tokens are defined once in the Tailwind `@theme` block in `src/styles/globals.css`. No raw hex values in components.
- UI primitives live in `src/components/ui/` (Button, Field, Select, Dialog). Reuse them before writing new controls.
- `Design/` is separate: every HTML file there is self-contained, with no external CSS files.

## Git

- Never add attribution lines to commits or pull request descriptions.
- Commit only when asked.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
