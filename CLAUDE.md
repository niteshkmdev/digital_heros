# CLAUDE.md

Shared project instructions live in `AGENTS.md`:

@AGENTS.md

## Status emojis

Use these in the master tracker, section trackers and handoffs. Always write the emoji with its word.

| Emoji | Meaning |
|---|---|
| ⚪ | Not planned |
| 🔵 | Planned |
| 🟡 | In progress |
| ✅ | Done and verified |
| ❌ | Blocked or failed (give the reason) |

All trackers use tables, like `Plans/00-Master-Tracker.md`: one row per task or subtask with ID, name, Status (emoji and word) and notes. No bullet checklists. The handoff stays as a list.

## Claude Code specifics

- Project subagents are in `.claude/agents/`. Use them only when the user asks for subagents.
- Commands:
  - `npm run dev` (Turbopack)
  - `npm run build`
  - `npm run lint`
  - `npm run typecheck` (runs `next typegen` first)
  - `npm run format`, `npm run format:check`
  - `npm test`
  - `npm run db:up` / `db:down` (local Postgres in Docker), `db:generate`, `db:migrate`, `db:seed`, `db:studio`
  - `npm run s3:setup` (create the bucket and CORS rules; local RustFS or AWS), `npm run test:int` (needs `db:up`, `s3:setup`, `db:seed` and `npm run dev`)
