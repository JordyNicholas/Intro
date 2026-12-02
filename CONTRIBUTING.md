# Contributing to Intro

Thanks for helping make Intro better. This guide is for people who want to change code or docs.

## Before you start

1. Read [docs/HOWTO.md](docs/HOWTO.md) (and [CLI providers](docs/howto/cli-providers.md) if you touch desktop AI) so you know the product path.
2. Skim [docs/design/SOLUTION_DESIGN.md](docs/design/SOLUTION_DESIGN.md) and [docs/design/STACK.md](docs/design/STACK.md).
3. Prefer small, focused pull requests (one concern per PR).

## Setup

```bash
bun install
bunx playwright install chromium
bun run dev              # http://127.0.0.1:4317
bun run check
bun run test             # unit
bun run test:component -- --run
bun run test:e2e
bun run lint
```

Component tests, route axe, and how to register an axe exception: [docs/testing.md](docs/testing.md). Dev-only visual grid + Linux baseline: [docs/reference/visual-harness.md](docs/reference/visual-harness.md) (`/dev/harness`).

## Visual baseline

Run the visual suite on Linux with Chromium, Ubuntu 24.04, and Playwright 1.63.0. See the [baseline strategy](docs/reference/visual-harness.md#baseline-strategy) and [ADR 004](docs/decisions/004-checkpoint-fase-0.md).

1. **e2e** (`.github/workflows/ci.yml`) compares all 144 `*-linux.png` snapshots on every PR. Snapshot writes belong to the regeneration workflow.
2. **baseline-regen** (`.github/workflows/baseline-regen.yml`) is a maintainer-only `workflow_dispatch`. The **regen** job (`contents: read`) runs the branch and uploads the Linux snapshots. The **commit** job (`contents: write`) uses a clean checkout, validates the branch with `check-ref-format` and excludes `main`, and downloads the artifact under `$RUNNER_TEMP/regen`. It copies only regular files with the expected PNG name and signature into `e2e/harness-visual.spec.ts-snapshots/`. Branch code stays out of the commit job. Git hooks are disabled for the commit and push, and the push comes last with its token supplied through the environment.

GitHub dispatches the workflow after its YAML lands on the default branch. Running `gh workflow run --ref` before then returns HTTP 404. After merge, use **Actions → Baseline regen** or `gh workflow run 'Baseline regen' -f branch=<review-branch>` on a disposable branch.

A push using `GITHUB_TOKEN` leaves CI idle. After the PNG commit, dispatch **CI** manually on the same branch, or push an empty commit with a personal access token.

The maintainer creates the `baseline-update` label in GitHub settings and applies it to snapshot PRs. Use “Updates the Linux visual baseline” as the description.

For local regeneration on Ubuntu 24.04 or in `mcr.microsoft.com/playwright:v1.63.0-noble`, run `bun run test:e2e:visual:update` and review every changed PNG before committing.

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
- **Docs:** write project documentation in English and update the matching reference in the same PR as a behavior change. Keep product translations, quoted examples, and original source materials in their intended language.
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

Report vulnerabilities privately through the channel described in [SECURITY.md](SECURITY.md).

## Code of conduct

Be respectful. No harassment, personal attacks, or spam. The maintainer may close hostile or off-topic threads.
