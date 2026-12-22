# Project guardrails

- Read `proposal.md` for the broader project idea; confirm the current task's scope before making consequential decisions.
- Make small, reversible implementation decisions independently. Ask before changing scope, making consequential architecture decisions, deploying, or spending money.
- Avoid copying real student data into test fixtures or logs.
- Keep secrets out of the repository, prompts, and logs.
- Before asking the user for information needed to proceed, try to retrieve non-secret information yourself using available, authorized read-only tools. If the user must retrieve or configure something, include the most direct known link and navigation steps; say when a direct link is unverified. Never request secret values or connection strings in chat.
- Run checks relevant to the change; report what passed and what could not be verified.
- Preserve existing work and avoid destructive changes.

## UI work

- Before changing the UI, read `Tech2Elevate-UX-V2-Design-Package/DESIGN_V2.md`.

## Coordinating agents

- If you are asked to orchestrate, read `docs/agentic-development.md`, then the newest `*-orchestration-brief.md` in `docs/superpowers/specs/`. Git ignores that folder, so the brief exists only in the owner's main checkout. If it's missing, ask the owner.
- If you were given a single task, follow your dispatch instead.

## Shipping changes

- Never push to `main`. Open a PR and merge with `gh pr merge --merge` once CI passes.
- Merging deploys to production, so ask first.
- `git` and `gh` already use the right account here. Don't run `gh auth switch`; if access fails, stop and report it.
