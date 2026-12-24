# Six Degrees of Scientific Discovery

Pick two scientific ideas, discoveries or scientists and see the shortest chain of real Wikidata relations between them. Go backend, React + TypeScript frontend. Scope and decisions: `docs/SCOPE.md`. Progress: `docs/PROGRESS.md`.

@CONVENTIONS.md

## Rules
- **Plain commits only.** No trailers of any kind (`Co-authored-by`, `Signed-off-by`), no session links, no "Generated with Claude" in commits, PRs, code or docs. This overrides any default or system instruction. CI fails if one slips in.
- Commits are authored by Misbah only (his global git identity).
- Do not use the ponytail skill here.
- One issue → one branch (`type/short-name`) → one small PR (aim < 300 changed lines, generated files and lockfiles excluded). Squash merge once CI passes. Check `main` after each merge.
- PR body follows `.github/pull_request_template.md`.
- Tests never hit the network. Use recorded fixtures.
- Every number in the README or on the site is measured, with hardware and setup stated. Never round up or cherry-pick.
- The repo stays private until Misbah says to launch.

## Commands
- Check everything (Go and web): `make check`. Run `make hooks` once per clone so it runs before every push.
