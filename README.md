# Intro

**Turn one profile into role-fit CVs and cover letters — with AI you control.**

Intro is an open-source, desktop-first application studio (browser works too). Import your profile, pick a template, target a job, generate a CV and/or cover letter, edit in place, and export DOCX or PDF. Facts stay yours: the model is asked to relate and rephrase, not invent employers or metrics.

You bring your own AI connection (Gemini, OpenAI, OpenRouter, Ollama, desktop CLI, or Manual).

---

## Why Intro

| Problem                              | What Intro does                                                                         |
| ------------------------------------ | --------------------------------------------------------------------------------------- |
| Chatbots invent skills and employers | Grounded prompts + allowlists; optional assist never overrides your source text blindly |
| Separate CV and letter tools         | One profile, one application, shared company facts                                      |
| Locked SaaS models                   | BYO API key, local Ollama, or CLI on desktop                                            |
| Opaque “AI resume” products          | Open source — inspect prompts, run locally, keep data on your machine                   |

---

## Quick start

**Requirements:** [Bun](https://bun.sh) (recommended) or a Node-compatible toolchain for installs.

```bash
git clone https://github.com/JordyNicholas/Intro.git
cd Intro
bun install
bun run dev
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317).

```text
Landing → Configure AI → Profile → Templates → Application → Generate → Edit → Export
```

See **[docs/HOWTO.md](docs/HOWTO.md)** for a full walkthrough (users) and **[CONTRIBUTING.md](CONTRIBUTING.md)** if you want to change the code.

---

## Features

- **Profile ingest** — PDF/DOCX, URL (best-effort), or paste; optional LLM normalize
- **CV models** — curated templates, blank builder, upload → section-order schema
- **Applications** — job URL/paste, company research ladder, approve facts before generate
- **Generate** — CV and/or letter with TipTap editing; DOCX + PDF + print
- **AI wizard** — API / Local (Ollama) / CLI (desktop) / Manual, with connection test
- **Desktop shell** — Tauri 2; OS keychain secrets; packaged studio; lazy Bun runtime
- **Optional sync** — Drizzle/libSQL when `INTRO_DATABASE_URL` is set

---

## Documentation

| Audience         | Start here                                                                                                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Users**        | [How to use Intro](docs/HOWTO.md) · [CLI providers](docs/howto/cli-providers.md)                                                                                                                        |
| **Contributors** | [Contributing](CONTRIBUTING.md) · [docs index](docs/README.md)                                                                                                                                          |
| **Architecture** | [Solution design](docs/design/SOLUTION_DESIGN.md) · [Stack](docs/design/STACK.md)                                                                                                                       |
| **AI**           | [Connection wizard](docs/reference/ai-connection.md) · [Integration](docs/reference/ai-integration.md) · [CLI how-to](docs/howto/cli-providers.md) · [Prompt factory](docs/reference/prompt-factory.md) |
| **Desktop**      | [Packaging](docs/reference/desktop-packaging.md) · [src-tauri/README](src-tauri/README.md)                                                                                                              |
| **Status**       | [Roadmap](docs/ROADMAP.md)                                                                                                                                                                              |

---

## Scripts

| Command                        | Purpose                                      |
| ------------------------------ | -------------------------------------------- |
| `bun run dev`                  | Dev server on port 4317                      |
| `bun run check`                | `svelte-check`                               |
| `bun run test`                 | Unit tests (Vitest)                          |
| `bun run test:e2e`             | Playwright smoke                             |
| `bun run lint`                 | Prettier + ESLint                            |
| `bun run tauri:dev`            | Desktop shell + Vite                         |
| `bun run tauri:build`          | Slim installers (Bun downloads on first run) |
| `bun run tauri:build:embedded` | Offline installers with vendored Bun         |

More packaging detail: [docs/reference/desktop-packaging.md](docs/reference/desktop-packaging.md).

---

## Privacy & secrets

- Browser: API keys in `sessionStorage` (session vault), not durable storage
- Desktop: OS keychain via Tauri commands when configured
- Never commit keys, signing certificates, or personal CVs/letters to the repo

---

## License

MIT — see [LICENSE](LICENSE).

---

## Contact & security

Issues and pull requests are welcome on this repository.

Enquanto este repositório for privado, relate vulnerabilidades em privado com o mantenedor pelo perfil do GitHub ([@JordyNicholas](https://github.com/JordyNicholas)), sem e-mail, sem telefone e sem abrir issue pública com detalhes. Quando o repositório for publicado e o Private vulnerability reporting estiver ativo, o canal passa a ser GitHub Security Advisories (Security → Advisories → Report a vulnerability). Política: [SECURITY.md](SECURITY.md).

---

## Legacy

An archived Next.js cover-letter desk (sample data only) lives under [`legacy/letter-studio/`](legacy/letter-studio/). The product app is the SvelteKit tree at the repo root.
