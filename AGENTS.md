# Project instructions

Custom web-to-print platform (Digital Heroes Level 2 assignment). Requirements: `PRD.md`. Plans and trackers: `Plans/` (local only, git-ignored). Design prototypes: `Design/` (local only, git-ignored).

## Workflow

1. Read `Plans/00-Master-Plan.md` and `Plans/00-Master-Tracker.md`.
2. Open the plan and tracker for the section you are working on.
3. Tick tracker items only after they are verified. Update the master tracker when a section changes status.
4. Record new decisions in the decision log in the master plan.
5. If `Plans/` is missing (fresh clone), use `PRD.md` as the source of truth.

## Stack

- Next.js 16 (App Router, `src/`, Turbopack), React 19, TypeScript strict
- Tailwind CSS 4, Radix UI
- Backend inside Next.js: route handlers in `src/app/api/v1/**/route.ts`
- Better Auth (email and password, admin plugin for roles)
- PostgreSQL hosted on Supabase, accessed with Drizzle ORM. Do not use the Supabase SDK.
- AWS S3 with presigned uploads and downloads
- Razorpay payments, SMTP email

## Rules

- All API routes live under `/api/v1/`. Better Auth is mounted at `/api/v1/auth`.
- Every route validates input with Zod and checks session, role and ownership on the server. Hiding a button is not authorization.
- Route handlers stay thin. Business logic lives in `src/server/services/`, so a future mobile app can reuse the API.
- Money is stored as integers in the smallest currency unit (paise). Never use floats for money.
- Prices are always calculated on the server. Never trust an amount sent by the client.
- Print dimensions are stored in millimetres.
- Files never pass through the API body. The browser uploads to S3 with a presigned request, then sends the key back to be verified and saved.
- Customers never receive production files or other customers' data.
- Print-file generation and CSV merge run on the server.
- Never commit `.env`. Add every new variable to `.env.example`.
- Change the database only through Drizzle migrations.
- Mobile-first. Every screen works at 320px width without horizontal page scroll.
- Comment the reason for non-obvious code; the assignment asks for a well-commented codebase.

## Git

- Never add attribution lines to commits or pull request descriptions.
- Commit only when asked.
