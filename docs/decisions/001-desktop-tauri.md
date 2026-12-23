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

Scaffold under `src-tauri/` is buildable (`bun run tauri:dev` / `tauri:build`). Code signing remains optional. Default packages omit the ~100MB Bun binary; use `tauri:build:embedded` for offline installers.

## Consequences

- Browser stays the primary dev loop (`bun run dev`)
- `bun run desktop:dev` sets env flags without Rust; `bun run tauri:dev` runs the real shell
- CLI connection tests stop returning `external_blocked` when desktop env is set
- Packaged installers always include adapter-node `resources/studio`
- Bun runtime: lazy download into app data by default; optional `externalBin` via `tauri:build:embedded`
- `ensure_studio` starts studio with sidecar → cache/download → system bun/node; packaged launch verifies its own service before navigation (source development uses explicit `studio:serve`)
- CI builds unsigned Linux always; macOS/Windows signed jobs run only when repository secrets are configured
