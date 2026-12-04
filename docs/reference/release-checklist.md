# Release checklist — Intro

**Audience:** maintainers cutting a `v*` desktop release  
**Companion:** [`desktop-packaging.md`](./desktop-packaging.md) · [`.github/workflows/desktop-build.yml`](../../.github/workflows/desktop-build.yml)

Unsigned Linux + Windows installers always build on `v*` tags. Signed macOS / Windows jobs run only when repository secrets exist — never commit certificates.

---

## Before the tag

For the first release, verify the [MVP acceptance plan](../plan/MVP_PLAN.md) and record the tests, exact build, real-world acceptance, and supported platform checks in the release record. The [synthetic checkpoint](../plan/FIRST_RELEASE_EVIDENCE.md) is an input to that record, not a release decision.

1. Sync versions with `bun run bump-version -- <semver>` (updates `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`).
2. Fill [`../../.github/RELEASE_NOTES_TEMPLATE.md`](../../.github/RELEASE_NOTES_TEMPLATE.md) into the GitHub release description.
3. Confirm `bun run lint`, `bun run check`, `bun run test`, and `bun run test:e2e` are green on `main`.
4. Decide slim vs embedded Bun: default CI uses slim (`tauri:build`). Offline installers need a separate embedded workflow or local `tauri:build:embedded`.

---

## Cut the release

```bash
git checkout main && git pull
bun run bump-version -- 0.1.0   # example
git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml
git commit -m "chore: release v0.1.0"
git tag v0.1.0
git push origin main --tags
```

GitHub Actions **Desktop build** starts on the tag. Download artifacts from the run (AppImage/deb, MSI/NSIS; DMG when macOS secrets are set).

---

## Repository secrets (optional signing)

### macOS (notarized / signed)

| Secret                       | Purpose                                     |
| ---------------------------- | ------------------------------------------- |
| `APPLE_CERTIFICATE`          | Base64-encoded `.p12` developer certificate |
| `APPLE_CERTIFICATE_PASSWORD` | Password for the `.p12`                     |
| `KEYCHAIN_PASSWORD`          | Temporary CI keychain password              |
| `APPLE_SIGNING_IDENTITY`     | e.g. `Developer ID Application: …`          |
| `APPLE_ID`                   | Apple ID for notarization                   |
| `APPLE_PASSWORD`             | App-specific password                       |
| `APPLE_TEAM_ID`              | Team ID                                     |

Job skips when `APPLE_CERTIFICATE` or `APPLE_SIGNING_IDENTITY` is missing.

### Windows (Tauri updater signing)

| Secret                               | Purpose                      |
| ------------------------------------ | ---------------------------- |
| `TAURI_SIGNING_PRIVATE_KEY`          | Tauri private key (minisign) |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Key password if encrypted    |

Generate locally with `bunx tauri signer generate` (or `bun run tauri signer generate`) — store only in GitHub Secrets.

Job skips when `TAURI_SIGNING_PRIVATE_KEY` is missing.

### Linux

Always **unsigned** in CI (AppImage + deb). Suitable for OSS demos; Gatekeeper/SmartScreen trust requires signed OS jobs above.

---

## Demo without signing

For showing Intro to others without Apple/Windows certs:

1. Tag a release (or run **Desktop build** via `workflow_dispatch`).
2. Share the **unsigned** Linux/Windows artifacts from the Actions run.
3. Or run from source: `bun install && bun run dev` → Manual AI → Load sample profile → generate.

Signed / notarized installers remain maintainer-owned once secrets are configured.
