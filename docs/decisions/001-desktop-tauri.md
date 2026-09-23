# Desktop shell — Tauri

**Status:** Accepted  
**Date:** 2026-09-23

## Context

Intro is desktop-first for CLI providers and local SQLite. Browser builds already support API BYOK, Ollama (server-reachable), and Manual.

## Decision

Use **Tauri 2** as the desktop shell wrapping the SvelteKit UI.

- Capability detection: `__TAURI_INTERNALS__` / `INTRO_DESKTOP=1`
- CLI kind enabled only when `cliAllowed`
- Default durable DB path for desktop: `file:./data/intro.db` via `INTRO_DATABASE_URL`

Scaffold lives under `src-tauri/` (minimal). Full packaging and OS keychain remain follow-ups.

## Consequences

- Browser stays the primary dev loop (`bun run dev`)
- `bun run desktop:dev` documents the Tauri path once Rust toolchain is present
- CLI connection tests stop returning `external_blocked` when desktop env is set
