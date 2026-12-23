# Durable persistence — Drizzle + libSQL

**Status:** Accepted  
**Date:** 2026-09-23  
**Updated:** 2026-09-23

## Context

Browser `localStorage` is the default for profile, applications, and public AI connection metadata. Keys stay in `sessionStorage` (browser) or OS keychain / desktop cache (desktop). The stack locks Drizzle + libSQL/Turso for desktop/dev durability.

## Decision

- Add Drizzle schema `synced_state` and `@libsql/client`
- Enable when `INTRO_DATABASE_URL` is set (file or Turso)
- Browser stores remain source of truth; `mirrorSync` best-effort PUTs public payloads to `/api/sync`
- **Reject** any sync body that includes `apiKey`
- **Pull-on-empty:** `hydrateFromMirrorIfEmpty()` GETs `/api/sync` once on boot and fills missing local buckets only (profile, applications, connection public, template prefs)
- Prefs blob: preferred CV/letter template ids, custom blank, uploaded CV template

## Consequences

- Local-only by default (no env → `/api/sync` returns 503)
- Desktop/dev can set `INTRO_DATABASE_URL=file:./data/intro.db`
- Clearing storage creates a new `deviceId` and cannot pull prior rows
- Connection hydrate restores public metadata only — API keys still come from session/keychain

The mirror is a single-user local service, not an authenticated network API. Both
GET and PUT require an actual loopback peer, a loopback Host, no proxy headers,
and a same-origin browser request (or a local non-browser client). Do not expose
this endpoint through a proxy or as a multi-user hosted API. A configured Turso
backend changes storage only, not the local HTTP access policy. Existing safe
device IDs are retained; new IDs require cryptographic randomness. PUT validates
all buckets before writing and caps JSON at 32 MiB and 15 seconds. Responses are
not cached, and database error details are not returned. This does not protect
against another process running as the same OS user.
