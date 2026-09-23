# Intro

Turn one profile into role-fit introductions — CV and cover letter, on your terms.

Intro is a **desktop-first application studio** (responsive for mobile). You bring your own AI (API, Ollama, or CLI). Facts stay yours; the model does not invent employers or metrics.

## Quick start

```bash
bun install
bun run dev
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317).

Flow: **Landing → Configure AI → Studio** (profile → templates → application → generate → edit → export).

## Documentation

Start at **[docs/README.md](docs/README.md)**. Progress: **[docs/ROADMAP.md](docs/ROADMAP.md)**.

| Doc                                                | Role                          |
| -------------------------------------------------- | ----------------------------- |
| [Roadmap](docs/ROADMAP.md)                         | Shipped / remaining           |
| [Brand & market](docs/reference/branding.md)       | Identity, landing, visual kit |
| [AI connection](docs/reference/ai-connection.md)   | Wizard + adapters             |
| [AI integration](docs/reference/ai-integration.md) | BYOK, Gemini models, failures |
| [Stack](docs/design/STACK.md)                      | SvelteKit + Bun + …           |
| [Solution design](docs/design/SOLUTION_DESIGN.md)  | Domain & build order          |
| [Decisions](docs/decisions/)                       | ADRs (Tauri, Drizzle)         |

## Scripts

| Command                            | Purpose                                                  |
| ---------------------------------- | -------------------------------------------------------- |
| `bun run dev`                      | Dev server on port 4317                                  |
| `bun run desktop:dev`              | Dev with desktop + local SQLite flags                    |
| `bun run build:desktop`            | adapter-node production build for the desktop shell      |
| `bun run package:studio-resources` | Copy build → `src-tauri/resources/studio`                |
| `bun run fetch:bun-sidecar`        | Download Bun for optional embed builds (gitignored)      |
| `bun run studio:serve`             | Studio process for local/Tauri fallback                  |
| `bun run tauri:dev`                | Tauri 2 shell + Vite (CLI + keychain)                    |
| `bun run tauri:build`              | Package installers (studio; Bun lazy on first run)       |
| `bun run tauri:build:embedded`     | Package with vendored Bun sidecar (~100MB)               |
| `bun run build`                    | Production build                                         |
| `bun run check`                    | `svelte-check`                                           |
| `bun run test`                     | Vitest unit tests                                        |
| `bun run test:e2e`                 | Playwright smoke                                         |
| `bun run lint`                     | Prettier check                                           |
| `bun run lint:eslint`              | ESLint (opt-in until Svelte navigation debt is cleared) |

## Legacy letter studio

The previous Next.js cover-letter desk lives under [`legacy/letter-studio/`](legacy/letter-studio/). Master PDFs remain in [`letters/`](letters/).
