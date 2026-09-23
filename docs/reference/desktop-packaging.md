# Desktop packaging — Intro

**Status:** Working notes for unsigned builds + signing later  
**Companion:** [`../decisions/001-desktop-tauri.md`](../decisions/001-desktop-tauri.md) · [`../../src-tauri/README.md`](../../src-tauri/README.md)

## Dev vs package

| Mode | Command | What loads |
| ---- | ------- | ---------- |
| Env flags only | `bun run desktop:dev` | Vite on `:4317` with CLI + keychain secretRef |
| Tauri + Vite | `bun run tauri:dev` | Native shell; `devUrl` → `:4317` |
| Packaged app | `bun run tauri:build` | Bootstrap UI in `src-tauri/desktop-ui` that **polls** `:4317` and navigates when the studio is up |

Packaged builds do **not** embed the Bun/SvelteKit server yet. Keep `bun run desktop:dev` (or `tauri:dev`) running for the full studio path, or open the bootstrap window after starting the server.

## Unsigned installers

```bash
bun run tauri:build
```

Artifacts land under `src-tauri/target/release/bundle/` (platform-specific). These are **unsigned**.

## Signing later (no secrets in-repo)

Do **not** commit certificates, notary credentials, or Apple/Windows secrets. When ready:

1. **macOS** — Developer ID Application cert + notarytool; configure via Tauri env (`APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`) or CI OIDC. See Tauri “macOS code signing” docs.
2. **Windows** — Authenticode cert; set `TAURI_SIGNING_PRIVATE_KEY` / certificate thumbprint per Tauri Windows signing docs.
3. **Linux** — usually distribute `.deb`/`.AppImage` unsigned or via distro packaging; optional GPG detach-sign of checksums.

Prefer CI secrets managers over local `.env` files checked into git.

## Keychain

Packaged shells expose `keychain_get` / `keychain_set` / `keychain_delete`. Browser builds keep `sessionStorage`.
