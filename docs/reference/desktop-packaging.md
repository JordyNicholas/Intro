# Desktop packaging — Intro

**Status:** Packaged studio server + CI signing gates  
**Companion:** [`../decisions/001-desktop-tauri.md`](../decisions/001-desktop-tauri.md) · [`../../src-tauri/README.md`](../../src-tauri/README.md)

## Dev vs package

| Mode | Command | What loads |
| ---- | ------- | ---------- |
| Env flags only | `bun run desktop:dev` | Vite on `:4317` with CLI + keychain secretRef |
| Studio sidecar script | `bun run studio:serve` | Packaged resources → `build/` → Vite `dev` |
| Desktop Node build | `bun run build:desktop` | `@sveltejs/adapter-node` → `build/` |
| Stage for Tauri | `bun run package:studio-resources` | Copies `build/` → `src-tauri/resources/studio/` |
| Tauri + Vite | `bun run tauri:dev` | Native shell; `devUrl` → `:4317` |
| Packaged app | `bun run tauri:build` | `beforeBuildCommand` builds + packs studio; `ensure_studio` starts it |

### `ensure_studio` (embedded runtime)

Order of operations when `:4317` is down:

1. **Packaged resources** — `resource_dir/studio/index.js` (adapter-node output). Spawn with **bun**, then **node**.
2. **Repo checkout** — `bun run studio:serve` from `INTRO_REPO_ROOT` or a discovered Intro root.
3. Otherwise surface a clear error in the bootstrap UI.

Still requires Bun or Node on the machine PATH (the JS runtime is not vendored into the installer yet — that remains a size/trade-off follow-up).

## Unsigned installers

```bash
bun run tauri:build
```

Artifacts: `src-tauri/target/release/bundle/`. CI Linux job: [`.github/workflows/desktop-build.yml`](../../.github/workflows/desktop-build.yml).

## Signing (secrets in GitHub only)

Do **not** commit certificates or passwords. Configure repository secrets, then tag `v*` or run **Desktop build** via `workflow_dispatch`:

| Platform | Job runs when these secrets are set |
| -------- | ----------------------------------- |
| macOS | `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `KEYCHAIN_PASSWORD`, plus notary `APPLE_ID` / `APPLE_PASSWORD` / `APPLE_TEAM_ID` |
| Windows | `TAURI_SIGNING_PRIVATE_KEY` (and optional `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`) |
| Linux | Always builds **unsigned** AppImage/deb |

Missing secrets → signed jobs are skipped (no failure).

## Keychain

Packaged shells expose `keychain_get` / `keychain_set` / `keychain_delete`. Browser builds keep `sessionStorage`.
