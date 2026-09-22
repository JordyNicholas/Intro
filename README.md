# Intro

Turn one profile into role-fit introductions — CV and cover letter, on your terms.

Intro is a **desktop-first application studio** (responsive for mobile). You bring your own AI (API, Ollama, or CLI). Facts stay yours; the model does not invent employers or metrics.

## Documentation (locked design)

Start at **[docs/README.md](docs/README.md)**.

| Doc | Role |
| --- | --- |
| [Brand & market](docs/reference/branding.md) | Identity, landing, visual kit, AI posture |
| [AI connection](docs/reference/ai-connection.md) | Setup wizard, API / local / CLI fields, test contract |
| [Stack](docs/design/STACK.md) | SvelteKit, Bun, Drizzle/libSQL, TipTap, Valibot, BYO LLM |
| [Solution design](docs/design/SOLUTION_DESIGN.md) | Domain, ports, pipelines, prompt library, build order |

## Current codebase (letter studio)

Until the SvelteKit rebuild lands, `main` still ships the **personal bilingual cover-letter desk** (Next.js) used to tailor and print Jordy’s letter.

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317). Master PDFs live in `letters/`. Rebuild with:

```bash
node --experimental-strip-types scripts/export-letters.ts
```

The letter studio will not invent figures — only CV/LinkedIn-grounded claims plus your “why this company” line. That rule carries into the product design above.
