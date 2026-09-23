# Durable persistence — Drizzle + libSQL

**Status:** Accepted  
**Date:** 2026-09-23

## Context

Browser `localStorage` is the default for profile, applications, and public AI connection metadata. Keys stay in `sessionStorage`. The stack locks Drizzle + libSQL/Turso for desktop/dev durability.

## Decision

- Add Drizzle schema `synced_state` and `@libsql/client`
- Enable when `INTRO_DATABASE_URL` is set (file or Turso)
- Browser stores remain source of truth; `mirrorSync` best-effort PUTs public payloads to `/api/sync`
- **Reject** any sync body that includes `apiKey`

## Consequences

- Local-only by default (no env → `/api/sync` returns 503)
- Desktop/dev can set `INTRO_DATABASE_URL=file:./data/intro.db`
- Pull-on-empty hydration can land later; dual-write is enough for v1 durability opt-in
