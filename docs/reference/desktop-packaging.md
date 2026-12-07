# Desktop packaging — Intro

**Status:** Packaged studio + lazy Bun (optional embed)  
**Companion:** [`../decisions/001-desktop-tauri.md`](../decisions/001-desktop-tauri.md) · [`../../src-tauri/README.md`](../../src-tauri/README.md)

## Dev vs package

| Mode                   | Command                            | What loads                                                       |
| ---------------------- | ---------------------------------- | ---------------------------------------------------------------- |
| Env flags only         | `bun run desktop:dev`              | Vite on `:4317`                                                  |
| Studio script          | `bun run studio:serve`             | Packaged resources → `build/` → Vite `dev`                       |
| Desktop Node build     | `bun run build:desktop`            | adapter-node → `build/`                                          |
| Stage studio           | `bun run package:studio-resources` | → `src-tauri/resources/studio/` with locked runtime dependencies |
| Fetch Bun sidecar      | `bun run fetch:bun-sidecar`        | → `src-tauri/binaries/intro-bun-<triple>` (~100MB, gitignored)   |
| Tauri + Vite           | `bun run tauri:dev`                | Shell + `devUrl` `:4317`                                         |
| Packaged app (default) | `bun run tauri:build`              | Studio only; Bun downloads to app data on first run              |
| Offline installer      | `bun run tauri:build:embedded`     | Studio + vendored Bun `externalBin`                              |

### `ensure_studio` order

1. Optional **Bun sidecar** (`binaries/intro-bun`) when the build used `tauri:build:embedded`
2. Cached Bun under app data (`…/runtime/bun`), downloading from GitHub releases if missing — emits `studio-progress` events (download / extract) for the desktop splash UI
3. System `bun` / `node` + packaged studio
4. Repo `bun run studio:serve` (`INTRO_REPO_ROOT` / discovered checkout)

Default installers stay small; first launch needs network (or system Bun/Node) unless you shipped an embedded build.

## Unsigned installers

```bash
bun run tauri:build            # slim (lazy Bun)
bun run tauri:build:embedded   # offline (vendored Bun)
```

Default `beforeBuildCommand` runs `build:desktop` and `package:studio-resources` only.
The adapter-node build leaves production imports external. Staging installs the corresponding locked dependencies for the target build platform, with lifecycle scripts disabled. The user does not need to install npm dependencies on first launch. This is separate from acquiring Bun for a slim build.
`tauri:build:embedded` fetches the sidecar and merges `src-tauri/tauri.embedded.json`.

### Check the staged payload before native testing

```sh
bun run build:desktop
bun run package:studio-resources
bun scripts/smoke-studio-resources.mjs
```

The smoke test launches the staged files outside the checkout, then checks that setup renders and that the Manual job-intake endpoint accepts a synthetic posting. Running inside the repository can hide missing dependencies because the server can resolve packages from the checkout. A pass here is not a Tauri installer or WebView check.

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
