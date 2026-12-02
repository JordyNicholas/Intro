## Project configuration

- **Language:** TypeScript
- **App:** SvelteKit (Svelte 5 runes)
- **Package manager:** Bun
- **Styling:** CSS variables + UnoCSS (tokens in `src/app.css`; visual M3 + Roboto Flex — ADR 003)
- **M3 tokens:** `bun run gen:m3-tokens` (do not edit generated files); `outline-variant` is decorative only; custom property colors stay hex; `color-mix` needs a solid fallback — tests `outline-variant-lint` and `color-mix-fallback` — [m3-tokens.md](docs/reference/m3-tokens.md) · [branding.md](docs/reference/branding.md)
- **Validation:** Valibot (add as schemas grow)
- **AI:** `LlmProvider` port — noop, Gemini, OpenAI, OpenRouter, Ollama, CLI; prompts in `src/lib/ai/prompts/` — see `docs/reference/prompt-factory.md`
- **UX:** Confirm before interrupt + wizard drafts — `docs/reference/ux-conventions.md`
- **Docs:** Write project documentation in English. Preserve localized product copy, examples, and source materials. User how-to `docs/HOWTO.md`; contributor guide `CONTRIBUTING.md`

Read `docs/design/SOLUTION_DESIGN.md`, `docs/design/STACK.md`, and `docs/ROADMAP.md` before adding features.

Do not reintroduce Next.js/React for the product app. Legacy letter code is under `legacy/letter-studio/` only (anonymized sample desk).
