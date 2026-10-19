# Testing — Intro

Unit tests (Vitest node), component tests (Vitest browser / Chromium), and Playwright e2e. No live network and no personal data in fixtures — use synthetic names (`Jane Doe`, `Acme Cloud`, `example.com`).

## How to run

```bash
bunx playwright install chromium   # once, for component + e2e
bun run test                       # unit (server project)
bun run test:component             # Svelte component tests (watch)
bun run test:component -- --run    # CI-style
bun run test:e2e                   # Playwright, including route axe
bun run check
bunx prettier --check .
bunx eslint . --max-warnings 0
```

CI (`.github/workflows/ci.yml`) keeps the six jobs: **format**, **lint**, **typecheck**, **test**, **build**, **e2e**. Component tests run in **test**; route axe runs in **e2e**.

## Component tests

Files: `src/**/*.svelte.{test,spec}.ts`. They run in **Vitest browser mode** (Playwright Chromium), not jsdom.

Why browser mode: Svelte 5 runes, real keyboard, and axe-core need a document Chromium already used by e2e. The previous `vite.config.ts` already excluded `*.svelte.test` from the node project — this repo adds the matching **client** project instead of jsdom/`@testing-library/svelte`.

Render with `vitest-browser-svelte`. Layout-owned context (studio language) uses the test-only `src/lib/testing/StudioLangHost.svelte` wrapper. Example: `src/lib/components/studio/ThemeToggle.svelte.test.ts`.

Shared axe helper: `src/lib/testing/axe.ts`. It fails on `serious` / `critical` and prints **rule**, **target**, and **help**.

## Route axe (Q-F0-4)

Versioned list: `src/lib/testing/axe-routes.ts` (`AXE_PAGE_ROUTES`). Playwright walks each route in light and dark (`e2e/axe-routes.spec.ts`). Studio pages seed the existing **Manual only** session plus a Jane Doe fixture — no API key.

`/api/*` is listed in `AXE_EXCLUDED_SURFACES` (JSON handlers; LLM routes stay on unit tests + Manual e2e).

### Add a route

1. Add the `+page.svelte` as usual.
2. Append a row to `AXE_PAGE_ROUTES` (`id`, `path`, `file`, `setup`, `readyHeading`, `themes`).
3. If the page needs the studio session, use `setup: 'manual-studio'` and extend `axeManualStudioState` with synthetic data only.
4. If it is not a document UI (API handler, etc.), add `AXE_EXCLUDED_SURFACES` instead.
5. `src/lib/testing/axe-routes.test.ts` fails when a `+page.svelte` is missing from the list.

### Register an axe exception

Do **not** change product UI in a QA-infra PR. If a route fails `serious`/`critical`:

1. Add a named row to `AXE_ROUTE_EXCEPTIONS` in `src/lib/testing/axe-routes.ts`:

```ts
{
  id: 'QA-AXE-001',          // follow-up id
  ruleId: 'color-contrast',  // axe rule
  routeId: 'landing',        // AXE_PAGE_ROUTES.id
  theme: 'dark',             // optional; omit = both themes
  reason: 'why it stays and who owns the fix'
}
```

2. Cite that id in the PR. Stale rows (rule no longer fires) fail the e2e test — remove them.

Current waivers (U-F0-7a baseline): `QA-AXE-001` (`aria-required-children` on `setup-ai`), `QA-AXE-002` / `QA-AXE-003` (`label-content-name-mismatch` on `templates` and `application-desk`).
