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

## Visual baseline (dois workflows)

Chromium Linux, Ubuntu 24.04, Playwright 1.63.0. Ver [docs/reference/visual-harness.md](docs/reference/visual-harness.md#estratégia-de-baseline) e [ADR 004](docs/decisions/004-checkpoint-fase-0.md).

1. **e2e** (`.github/workflows/ci.yml`) — em todo PR. Compara as 144 `*-linux.png`. **Não** escreve snapshots.
2. **baseline-regen** (`.github/workflows/baseline-regen.yml`) — **só mantenedor**, `workflow_dispatch`. Dois jobs: **regen** (`contents: read`) roda o código da branch e sobe só `*-linux.png` como artefato; **commit** (`contents: write`) faz checkout limpo, revalida o input (`check-ref-format`, nunca `main`), baixa o artefato em `$RUNNER_TEMP/regen` (nunca no worktree), copia só arquivos regulares cujo nome bate com `^[a-z0-9-]+-linux\.png$` e com a assinatura PNG para `e2e/harness-visual.spec.ts-snapshots/`, `core.hooksPath=/dev/null`, `commit --no-verify`. Nenhum código da branch roda no job commit. O `git push` é o último passo (`--no-verify`, token por env). **Nunca na `main`**.

O GitHub só despacha `workflow_dispatch` de um workflow que **já existe na branch padrão** (`main`). `gh workflow run --ref` numa feature branch devolve HTTP 404 até o merge. Depois do merge: Actions → Baseline regen, ou `gh workflow run 'Baseline regen' -f branch=<não-main>` numa branch descartável — sem `on:` extra.

Um push com o `GITHUB_TOKEN` **não** dispara novos workflows (proteção do GitHub contra recursão). Depois do commit das PNGs, rode **CI** via `workflow_dispatch` na mesma branch (Actions → CI → Run workflow) ou um commit vazio com um PAT pessoal. Não use o `GITHUB_TOKEN` para forçar o e2e.

O PR que leva essas PNGs deve ter o label `baseline-update`. O **mantenedor cria** o label no GitHub (Settings → Labels: nome `baseline-update`, descrição `PR que só atualiza a baseline visual Linux`). Este repositório **não** cria o label por API.

Local (Ubuntu 24.04, ou `mcr.microsoft.com/playwright:v1.63.0-noble`): `bun run test:e2e:visual:update`. Revisar cada PNG antes de commitar.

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

Vulnerabilidades: enquanto o repositório for privado, contato privado com o mantenedor pelo perfil do GitHub ([@JordyNicholas](https://github.com/JordyNicholas)), sem e-mail, sem telefone e sem issue pública com detalhes. Quando o repositório for publicado e o Private vulnerability reporting estiver ativo, o canal passa a ser GitHub Security Advisories. Ver [SECURITY.md](SECURITY.md).

## Code of conduct

Be respectful. No harassment, personal attacks, or spam. The maintainer may close hostile or off-topic threads.
