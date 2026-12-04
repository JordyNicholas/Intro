# Desktop packaging — Intro

**Status:** Packaged studio + lazy Bun (optional embed)  
**Companion:** [`../decisions/001-desktop-tauri.md`](../decisions/001-desktop-tauri.md) · [`../../src-tauri/README.md`](../../src-tauri/README.md)

## Dev vs package

| Mode                   | Command                            | What loads                                                     |
| ---------------------- | ---------------------------------- | -------------------------------------------------------------- |
| Env flags only         | `bun run desktop:dev`              | Vite on `:4317`                                                |
| Studio script          | `bun run studio:serve`             | Packaged resources → `build/` → Vite `dev`                     |
| Desktop Node build     | `bun run build:desktop`            | adapter-node → `build/`                                        |
| Stage studio           | `bun run package:studio-resources` | → `src-tauri/resources/studio/`                                |
| Fetch Bun sidecar      | `bun run fetch:bun-sidecar`        | → `src-tauri/binaries/intro-bun-<triple>` (~100MB, gitignored) |
| Tauri + Vite           | `bun run tauri:dev`                | Shell + `devUrl` `:4317`                                       |
| Packaged app (default) | `bun run tauri:build`              | Studio only; Bun downloads to app data on first run            |
| Offline installer      | `bun run tauri:build:embedded`     | Studio + vendored Bun `externalBin`                            |

### `ensure_studio` order

1. Optional **Bun sidecar** (`binaries/intro-bun`) when the build used `tauri:build:embedded`
2. Cached Bun under app data (`…/runtime/bun`), downloading from GitHub releases if missing — emits `studio-progress` events (download / extract) for the desktop splash UI
3. System `bun` / `node` + packaged studio
4. Repo `bun run studio:serve` (`INTRO_REPO_ROOT` / discovered checkout)

Default installers stay small; first launch needs network (or system Bun/Node) unless you shipped an embedded build.

The packaged Windows app starts Studio and its runtime helpers without a separate console window. The Studio listener is local to the device (loopback only); first-run runtime download progress and startup failures belong in the Intro splash screen. Verify both a fresh install and a restart with a cached runtime without a console appearing.

## Unsigned installers

```bash
bun run tauri:build            # slim (lazy Bun)
bun run tauri:build:embedded   # offline (vendored Bun)
```

Default `beforeBuildCommand` runs `build:desktop` and `package:studio-resources` only.
`tauri:build:embedded` fetches the sidecar and merges `src-tauri/tauri.embedded.json`.

## Signing (secrets in GitHub only)

| Platform | Job runs when                                                              |
| -------- | -------------------------------------------------------------------------- |
| macOS    | `APPLE_CERTIFICATE` + `APPLE_SIGNING_IDENTITY` (+ related secrets) are set |
| Windows  | `TAURI_SIGNING_PRIVATE_KEY` is set                                         |
| Linux    | Always **unsigned**                                                        |

Full maintainer checklist (tag cut, secret names, bump script): [`release-checklist.md`](./release-checklist.md).

See [`.github/workflows/desktop-build.yml`](../../.github/workflows/desktop-build.yml). Never commit certificates.

```bash
bun run bump-version -- 0.1.0
git tag v0.1.0 && git push origin main --tags
```

## Keychain

`keychain_get` / `keychain_set` / `keychain_delete`. Browser keeps `sessionStorage`.
