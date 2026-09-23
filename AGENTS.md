## Project configuration

- **Language:** TypeScript
- **App:** SvelteKit (Svelte 5 runes)
- **Package manager:** Bun
- **Styling:** CSS variables + UnoCSS (ink-on-vellum tokens in `src/app.css`)
- **Validation:** Valibot (add as schemas grow)
- **AI:** `LlmProvider` port — `noop` + Gemini; prompt factory in `src/lib/ai/prompts/` — see `docs/reference/prompt-factory.md`
- **UX:** Confirm before interrupt + wizard drafts — `docs/reference/ux-conventions.md`

Read `docs/design/SOLUTION_DESIGN.md`, `docs/design/STACK.md`, and `docs/ROADMAP.md` before adding features.

Do not reintroduce Next.js/React for the product app. Legacy letter code is under `legacy/letter-studio/` only.
