# Desktop packaging — Intro

**Status:** Packaged studio + lazy Bun (optional embed)  
**Companion:** [`../decisions/001-desktop-tauri.md`](../decisions/001-desktop-tauri.md) · [`../../src-tauri/README.md`](../../src-tauri/README.md)

## Dev vs package

| Mode                   | Command                            | What loads                                                       |
| ---------------------- | ---------------------------------- | ---------------------------------------------------------------- |
| Env flags only         | `bun run desktop:dev`              | Vite on loopback `:4317`                                         |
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

A packaged executable without its Studio resources fails with a reinstall message rather than auto-running a discovered checkout. Source development continues through `bun run tauri:dev` or `bun run studio:serve`; those explicitly started development servers are not authenticated native sessions.

Slim installers need network (or system Bun/Node) on first launch. The AppImage from the Linux build includes Ubuntu’s Info-ZIP extractor and license, so a host `unzip` package is not needed. It still downloads Bun on the first launch. Install Ubuntu’s `unzip` package on the build machine to use the AppImage configuration below. The slim Ubuntu DEB declares `curl` and `unzip` for downloading and extracting Bun. Install it with `sudo apt install ./Intro_0.0.1_amd64.deb` (use the actual filename) so APT resolves the dependencies. Both DEB variants also declare the system D-Bus library (libdbus-1-3) for the encrypted Secret Service backend; the Bun-embedded DEB does not need the two Bun bootstrap tools for offline startup. Build Linux bundles with libdbus-1-dev installed. A desktop secret store that is unavailable or inaccessible does not prevent startup.

### Local service ownership

Packaged Intro uses the stable `127.0.0.1:4317` origin so existing browser-local data remains accessible. The shell refuses an occupied port without stopping the unrelated process. It spawns its own runtime with a fresh private random session secret, verifies an HMAC over a new challenge before the splash navigates, and never sends the secret over HTTP. Failed verification leaves Retry available; HTTP or TCP reachability alone is not ownership. The shell holds a child stdin pipe; normal shutdown or pipe closure after a crash ends the owned service. The packaged service also rejects unexpected Host, Origin, and cross-site browser requests. Development binds to loopback and refuses port fallback by default. This verifies ownership at startup, not every later WebView navigation; it is not a security boundary against code already running as the same OS user. Native WebView/credential acceptance remains separate.

### Runtime integrity

The pinned Bun release and all five supported archive/executable SHA-256 digests and sizes are maintained in `src-tauri/bun-runtime.json`. Archive digests were checked against the official [Bun 1.2.23 release assets](https://github.com/oven-sh/bun/releases/tag/bun-v1.2.23), and executable digests were computed from those verified archives. Both build-time sidecar preparation and first-launch runtime downloads consume this same manifest. A new release requires a reviewed manifest update rather than an unpinned version override.

The launcher verifies the cached executable before starting it, verifies each downloaded ZIP before extraction, and verifies the binary before atomically moving it out of a disposable staging directory. An integrity mismatch stops the attempt rather than switching to another runtime; a corrupt cache entry is removed so Retry can fetch fresh bytes. Network or extractor unavailability can still use a system Bun/Node supplied by the user. Packaged sidecars are verified before bundling; signed installers may transform executable bytes, so their distribution integrity is a separate release responsibility. This does not defend against an attacker that can modify the application or replace files concurrently as the same OS user.

## Unsigned installers

```bash
bun run tauri:build --bundles deb                                          # Linux DEB: system unzip
bun run tauri:build --config src-tauri/tauri.appimage.json --bundles appimage # Linux AppImage: bundled unzip
```

Default `beforeBuildCommand` runs `build:desktop` and `package:studio-resources` only.
The adapter-node build leaves production imports external. Staging installs the corresponding locked dependencies for the target build platform, with lifecycle scripts disabled. The user does not need to install npm dependencies on first launch. This is separate from acquiring Bun for a slim build. On x64 glibc Linux, staging excludes unused musl variants of libSQL, Rolldown and Lightning CSS when the corresponding glibc binaries are present. This keeps Linux AppImage bundling from scanning those incompatible binaries.
`tauri:build:embedded` fetches the sidecar and merges `src-tauri/tauri.embedded.json`.

### Check the staged payload before native testing

```sh
bun run build:desktop
bun run package:studio-resources
bun scripts/smoke-studio-resources.mjs
```

The smoke test launches the staged files outside the checkout, checks the session challenge, unexpected browser origins/hosts, parent-pipe shutdown, setup and synthetic Manual job intake, and writes and reads synthetic mirror data across a full server restart. On Unix, the staged resource directory is made non-writable. Running inside the repository can hide missing dependencies because the server can resolve packages from the checkout. The test supplies the separate database URL directly and does not exercise Tauri's launcher or WebView.

### Local SQLite mirror

For a fresh packaged install, Studio keeps its optional SQLite mirror at `data/intro.db` under the user's [Tauri app-local data directory](https://docs.rs/tauri/2.11.6/tauri/path/struct.PathResolver.html#method.app_local_data_dir), not under the installed resources. The embedded, cached, downloaded and system runtimes use the same location. A pre-existing mirror beside the packaged server remains in use unless a mirror already exists in app-local data; neither file is automatically copied or deleted. Repo development still uses its existing relative database. Credential persistence is separate from the SQLite mirror; see the [credential storage boundary](./credential-storage.md).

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

`keychain_get` / `keychain_set` / `keychain_delete`. A matching acknowledged entry can be restored; otherwise the session is the fallback. No new durable plaintext cache is written.

The native launcher sets the adapter-node request ceiling to 32 MiB. This is
above the reader's narrower document-specific upload limits and supports larger
local application mirrors; the sync API enforces its own bounded JSON input.
The staged smoke test imports a valid PDF larger than adapter-node's original
512 KiB default.
