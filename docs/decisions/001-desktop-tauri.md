# Desktop shell — Tauri

**Status:** Accepted  
**Date:** 2026-09-23  
**Updated:** 2026-09-23

## Context

Intro is desktop-first for CLI providers and local SQLite. Browser builds already support API BYOK, Ollama (server-reachable), and Manual.

## Decision

Use **Tauri 2** as the desktop shell wrapping the SvelteKit UI.

- Capability detection: `__TAURI_INTERNALS__` / `__INTRO_DESKTOP__` / `INTRO_DESKTOP=1`
- CLI kind enabled only when `cliAllowed`
- Default durable DB path for desktop: `file:./data/intro.db` via `INTRO_DATABASE_URL`
- OS keychain via Tauri commands (`keychain_get` / `keychain_set` / `keychain_delete`) using the `keyring` crate; `secretRef: "keychain"`

Scaffold under `src-tauri/` is buildable (`bun run tauri:dev` / `tauri:build`). Code signing remains optional.

## Consequences

- Browser stays the primary dev loop (`bun run dev`)
- `bun run desktop:dev` sets env flags without Rust; `bun run tauri:dev` runs the real shell
- CLI connection tests stop returning `external_blocked` when desktop env is set
- Packaged webview ships a bootstrap UI that calls `ensure_studio` (spawns `bun run studio:serve` when the checkout is found) then opens `:4317`
- CI builds unsigned Linux bundles; signing remains opt-in via repository secrets
