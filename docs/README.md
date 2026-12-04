# Intro documentation

Product and engineering docs for **Intro**. The app lives at the repo root (SvelteKit). Keep docs in sync with code in the same PR when behavior changes.

## Start here

| I am…                   | Read                                                         |
| ----------------------- | ------------------------------------------------------------ |
| Using the app           | [HOWTO.md](./HOWTO.md)                                       |
| Contributing code       | [../CONTRIBUTING.md](../CONTRIBUTING.md)                     |
| Checking what’s shipped | [ROADMAP.md](./ROADMAP.md)                                   |
| Running tests           | [testing.md](./testing.md)                                   |
| Visual harness (dev)    | [reference/visual-harness.md](./reference/visual-harness.md) |
| Generate-quality track  | [backlog/generate-quality.md](./backlog/generate-quality.md) |

First release: [Roadmap](./ROADMAP.md) · [MVP acceptance plan](./plan/MVP_PLAN.md) · [First-release evidence](./plan/FIRST_RELEASE_EVIDENCE.md) · [Implementation prompt for agents](./plan/RELEASE_AGENT_PROMPT.md).

## Users & product

| Doc                                                          | Role                                      |
| ------------------------------------------------------------ | ----------------------------------------- |
| [HOWTO.md](./HOWTO.md)                                       | Index → setup / run / AI / CLI / use      |
| [howto/01-initial-setup.md](./howto/01-initial-setup.md)     | Bun, clone, install                       |
| [howto/02-run-the-app.md](./howto/02-run-the-app.md)         | Dev server + desktop                      |
| [howto/03-configure-ai.md](./howto/03-configure-ai.md)       | AI wizard overview                        |
| [howto/cli-providers.md](./howto/cli-providers.md)           | Shared CLI integration + Cursor models    |
| [howto/04-use-the-app.md](./howto/04-use-the-app.md)         | Profile → generate → export               |
| [reference/branding.md](./reference/branding.md)             | Name, positioning, visual tokens          |
| [reference/m3-tokens.md](./reference/m3-tokens.md)           | M3 token generator + app aliases (U-F2-2) |
| [reference/ux-conventions.md](./reference/ux-conventions.md) | Confirm-before-interrupt, wizard drafts   |

## AI

| Doc                                                          | Role                        |
| ------------------------------------------------------------ | --------------------------- |
| [reference/ai-connection.md](./reference/ai-connection.md)   | Wizard kinds and adapters   |
| [reference/ai-integration.md](./reference/ai-integration.md) | BYOK, models, failure codes |
| [reference/prompt-factory.md](./reference/prompt-factory.md) | Per-step prompt modules     |

## Architecture

| Doc                                                          | Role                                                  |
| ------------------------------------------------------------ | ----------------------------------------------------- |
| [design/STACK.md](./design/STACK.md)                         | Locked stack                                          |
| [design/SOLUTION_DESIGN.md](./design/SOLUTION_DESIGN.md)     | Domain model & pipelines                              |
| [testing.md](./testing.md)                                   | Unit, component, e2e axe                              |
| [reference/visual-harness.md](./reference/visual-harness.md) | Dev-only `/dev/harness` + Linux PNG baseline (U-F0-5) |
| [decisions/](./decisions/)                                   | ADRs (Tauri, Drizzle)                                 |

## Desktop & templates

| Doc                                                                | Role                                |
| ------------------------------------------------------------------ | ----------------------------------- |
| [reference/desktop-packaging.md](./reference/desktop-packaging.md) | Tauri build, lazy Bun, signing      |
| [models/README.md](./models/README.md)                             | CV / letter model references (PDFs) |
| [../templates/SCHEMA.md](../templates/SCHEMA.md)                   | Locked Markdown instruction schema  |

## Repo map

```text
README.md          Project overview (open source)
CONTRIBUTING.md    Contributor guide
LICENSE            MIT
docs/HOWTO.md      User how-to index
docs/howto/        Setup · run · AI · CLI · use
docs/design/       Architecture
docs/reference/    Product & AI reference
docs/decisions/    ADRs
docs/models/       Template bibliography
templates/         Markdown instruction contracts (SCHEMA.md)
src/               SvelteKit product
src-tauri/         Desktop shell
legacy/            Archived sample letter desk (not the product)
```
