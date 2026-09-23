# Desktop packaging — Intro

**Status:** Working notes for unsigned builds + signing later  
**Companion:** [`../decisions/001-desktop-tauri.md`](../decisions/001-desktop-tauri.md) · [`../../src-tauri/README.md`](../../src-tauri/README.md)

## Dev vs package

| Mode | Command | What loads |
| ---- | ------- | ---------- |
| Env flags only | `bun run desktop:dev` | Vite on `:4317` with CLI + keychain secretRef |
| Studio sidecar script | `bun run studio:serve` | Preview if `build/` exists, else Vite `dev` |
| Tauri + Vite | `bun run tauri:dev` | Native shell; `devUrl` → `:4317` |
| Packaged app | `bun run tauri:build` | Bootstrap UI calls `ensure_studio` (spawn `studio:serve` when the repo is found), then navigates to `:4317` |

### `ensure_studio` (sidecar spawn)

The packaged shell probes `127.0.0.1:4317`. If it is down, Tauri runs:

```bash
bun run studio:serve
```

from the Intro checkout. Resolution order:

1. `INTRO_REPO_ROOT` (absolute path to the repo)
2. Walk from cwd / executable looking for `package.json` + `src-tauri/`

Requirements: **Bun on `PATH`**. A fully embedded Node/Bun binary inside the installer is still a follow-up.

## Unsigned installers

```bash
bun run tauri:build
```

Artifacts land under `src-tauri/target/release/bundle/` (platform-specific). These are **unsigned**.

CI: [`.github/workflows/desktop-build.yml`](../../.github/workflows/desktop-build.yml) builds a Linux unsigned bundle on `v*` tags or `workflow_dispatch`.

## Signing later (no secrets in-repo)

Do **not** commit certificates, notary credentials, or Apple/Windows secrets. When ready:

1. **macOS** — Developer ID Application cert + notarytool; configure via Tauri env (`APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`) or CI OIDC. See Tauri “macOS code signing” docs.
2. **Windows** — Authenticode cert; set `TAURI_SIGNING_PRIVATE_KEY` / certificate thumbprint per Tauri Windows signing docs.
3. **Linux** — usually distribute `.deb`/`.AppImage` unsigned or via distro packaging; optional GPG detach-sign of checksums.

Prefer CI secrets managers over local `.env` files checked into git. The macOS signed job in `desktop-build.yml` is intentionally disabled (`if: false`) until those secrets exist.

## Keychain

Packaged shells expose `keychain_get` / `keychain_set` / `keychain_delete`. Browser builds keep `sessionStorage`.
