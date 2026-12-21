# CLAUDE.md

Shared project instructions live in `AGENTS.md`:

@AGENTS.md

## Claude Code specifics

- Project subagents are in `.claude/agents/`. Use them only when the user asks for subagents.
- Commands (available after the scaffold in plan 02):
  - `npm run dev` (Turbopack)
  - `npm run build`
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `npm run db:generate`, `npm run db:migrate`, `npm run db:seed`
