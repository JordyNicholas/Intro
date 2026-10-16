# Contributing to Intro

Thanks for helping make Intro better. This guide is for people who want to change code or docs.

## Before you start

1. Read [docs/HOWTO.md](docs/HOWTO.md) (and [CLI providers](docs/howto/cli-providers.md) if you touch desktop AI) so you know the product path.
2. Skim [docs/design/SOLUTION_DESIGN.md](docs/design/SOLUTION_DESIGN.md) and [docs/design/STACK.md](docs/design/STACK.md).
3. Prefer small, focused pull requests (one concern per PR).

## Setup

```bash
bun install
bun run dev          # http://127.0.0.1:4317
bun run check
bun run test
bun run lint
```

Desktop (optional): Rust toolchain + WebKitGTK on Linux — see [src-tauri/README.md](src-tauri/README.md).

### Demo in 5 minutes (no API key)

1. Open `/setup/ai` → **Manual only** → Enter studio.
2. **Profile** → **Load John Doe sample** (or import your own PDF).
3. **Templates** — pick a curated CV / letter model.
4. **Applications** → New application → paste a short job post → Generate.
5. Edit in place; with a real AI connection later, select text → **Rewrite**.

Release / signing for maintainers: [docs/reference/release-checklist.md](docs/reference/release-checklist.md).

## Project layout (useful paths)

| Path                    | Role                                              |
| ----------------------- | ------------------------------------------------- |
| `src/routes/`           | SvelteKit pages + API                             |
| `src/lib/`              | Domain, AI adapters, CV/letter, export            |
| `src/lib/ai/prompts/`   | Prompt factory modules                            |
| `src-tauri/`            | Tauri desktop shell                               |
| `docs/`                 | Design + reference (update with behavior changes) |
| `legacy/letter-studio/` | Archived sample desk — not the product            |

## Conventions

- **Language:** TypeScript · **App:** SvelteKit (Svelte 5 runes) · **Package manager:** Bun
- **AI:** depend on `LlmProvider`; wire adapters at the edge
- **UX:** confirm before interrupt; wizard drafts — [docs/reference/ux-conventions.md](docs/reference/ux-conventions.md)
- **Docs:** if behavior changes, update the matching `docs/` file in the same PR
- **No personal data** in fixtures, commits, or screenshots — use sample names (`John Doe`, `Alex Rivera`, `example.com`)

## Pull requests

1. Branch from `main`.
2. Keep commits readable (feature / fix / docs / test).
3. Ensure `bun run lint`, `bun run check`, and `bun run test` pass.
4. Describe what changed and how to verify.

## Reporting issues

Use GitHub Issues with:

- What you expected vs what happened
- Steps to reproduce
- OS / browser or desktop, and whether AI assist was enabled

Security-sensitive findings: report privately via GitHub Security Advisories on this repository (see [SECURITY.md](SECURITY.md)). Do not open a public issue.

## Code of conduct

Be respectful. No harassment, personal attacks, or spam. The maintainer may close hostile or off-topic threads.
