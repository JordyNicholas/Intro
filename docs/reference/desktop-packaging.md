# Desktop packaging — Intro

**Status:** Vendored Bun sidecar + packaged studio server  
**Companion:** [`../decisions/001-desktop-tauri.md`](../decisions/001-desktop-tauri.md) · [`../../src-tauri/README.md`](../../src-tauri/README.md)

## Dev vs package

| Mode | Command | What loads |
| ---- | ------- | ---------- |
| Env flags only | `bun run desktop:dev` | Vite on `:4317` |
| Studio script | `bun run studio:serve` | Packaged resources → `build/` → Vite `dev` |
| Desktop Node build | `bun run build:desktop` | adapter-node → `build/` |
| Stage studio | `bun run package:studio-resources` | → `src-tauri/resources/studio/` |
| Fetch Bun sidecar | `bun run fetch:bun-sidecar` | → `src-tauri/binaries/intro-bun-<triple>` (~100MB, gitignored) |
| Tauri + Vite | `bun run tauri:dev` | Shell + `devUrl` `:4317` |
| Packaged app | `bun run tauri:build` | Builds studio + fetches Bun + bundles both |

### `ensure_studio` order

1. Vendored **Bun sidecar** (`binaries/intro-bun`) + packaged `resources/studio`
2. System `bun` / `node` + packaged studio
3. Repo `bun run studio:serve` (`INTRO_REPO_ROOT` / discovered checkout)

Packaged installers no longer require Bun/Node on PATH when the sidecar fetch succeeded at build time.

## Unsigned installers

```bash
bun run tauri:build
```

`beforeBuildCommand` runs `build:desktop`, `package:studio-resources`, and `fetch:bun-sidecar`.

## Signing (secrets in GitHub only)

| Platform | Job runs when |
| -------- | ------------- |
| macOS | `APPLE_CERTIFICATE` + `APPLE_SIGNING_IDENTITY` (+ related secrets) are set |
| Windows | `TAURI_SIGNING_PRIVATE_KEY` is set |
| Linux | Always **unsigned** |

See [`.github/workflows/desktop-build.yml`](../../.github/workflows/desktop-build.yml). Never commit certificates.

## Keychain

`keychain_get` / `keychain_set` / `keychain_delete`. Browser keeps `sessionStorage`.
