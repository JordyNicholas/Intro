# Intro

Turn one profile into role-fit introductions — CV and cover letter, on your terms.

Intro is a **desktop-first application studio** (responsive for mobile). You bring your own AI (API, Ollama, or CLI). Facts stay yours; the model does not invent employers or metrics.

## Quick start

```bash
bun install
bun run dev
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317).

Flow: **Landing → Configure AI → Studio**.

## Documentation

Start at **[docs/README.md](docs/README.md)**.

| Doc | Role |
| --- | --- |
| [Brand & market](docs/reference/branding.md) | Identity, landing, visual kit |
| [AI connection](docs/reference/ai-connection.md) | Wizard + adapters |
| [Stack](docs/design/STACK.md) | SvelteKit + Bun + … |
| [Solution design](docs/design/SOLUTION_DESIGN.md) | Domain & build order |

## Scripts

| Command | Purpose |
| --- | --- |
| `bun run dev` | Dev server on port 4317 |
| `bun run build` | Production build |
| `bun run check` | `svelte-check` |
| `bun run test` | Vitest unit tests |
| `bun run lint` | Prettier + ESLint |

## Legacy letter studio

The previous Next.js cover-letter desk lives under [`legacy/letter-studio/`](legacy/letter-studio/). Master PDFs remain in [`letters/`](letters/).
