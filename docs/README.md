# Intro documentation

Product and engineering docs for **Intro**. The app lives at the repo root (SvelteKit). Keep docs in sync with code in the same PR when behavior changes.

## Start here

| I am…                   | Read                                     |
| ----------------------- | ---------------------------------------- |
| Using the app           | [HOWTO.md](./HOWTO.md)                   |
| Contributing code       | [../CONTRIBUTING.md](../CONTRIBUTING.md) |
| Checking what’s shipped | [ROADMAP.md](./ROADMAP.md)               |

## Users & product

| Doc                                                          | Role                                                |
| ------------------------------------------------------------ | --------------------------------------------------- |
| [HOWTO.md](./HOWTO.md)                                       | Walkthrough: AI setup → profile → generate → export |
| [reference/branding.md](./reference/branding.md)             | Name, positioning, visual tokens                    |
| [reference/ux-conventions.md](./reference/ux-conventions.md) | Confirm-before-interrupt, wizard drafts             |

## AI

| Doc                                                          | Role                        |
| ------------------------------------------------------------ | --------------------------- |
| [reference/ai-connection.md](./reference/ai-connection.md)   | Wizard kinds and adapters   |
| [reference/ai-integration.md](./reference/ai-integration.md) | BYOK, models, failure codes |
| [reference/prompt-factory.md](./reference/prompt-factory.md) | Per-step prompt modules     |

## Architecture

| Doc                                                      | Role                     |
| -------------------------------------------------------- | ------------------------ |
| [design/STACK.md](./design/STACK.md)                     | Locked stack             |
| [design/SOLUTION_DESIGN.md](./design/SOLUTION_DESIGN.md) | Domain model & pipelines |
| [decisions/](./decisions/)                               | ADRs (Tauri, Drizzle)    |

## Desktop & templates

| Doc                                                                | Role                           |
| ------------------------------------------------------------------ | ------------------------------ |
| [reference/desktop-packaging.md](./reference/desktop-packaging.md) | Tauri build, lazy Bun, signing |
| [models/README.md](./models/README.md)                             | CV / letter model references   |

## Repo map

```text
README.md          Project overview (open source)
CONTRIBUTING.md    Contributor guide
LICENSE            MIT
docs/HOWTO.md      User how-to
docs/design/       Architecture
docs/reference/    Product & AI reference
docs/decisions/    ADRs
docs/models/       Template bibliography
src/               SvelteKit product
src-tauri/         Desktop shell
legacy/            Archived sample letter desk (not the product)
```
