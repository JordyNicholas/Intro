# Release checklist — Intro

**Audience:** maintainers cutting a `v*` desktop release  
**Companion:** [`desktop-packaging.md`](./desktop-packaging.md) · [`.github/workflows/desktop-build.yml`](../../.github/workflows/desktop-build.yml)

Unsigned Linux and Windows installers always build on `v*` tags and manual runs. Signed macOS and Windows jobs require configured signing secrets and either a `v*` tag or an explicit signing choice on the manual run. Never commit certificates.

---

## Before the tag

For the first release, verify the [MVP acceptance plan](../plan/MVP_PLAN.md) and record the tests, exact build, real-world acceptance, and supported platform checks in the release record. Use the [release-candidate checklist](../plan/FIRST_RELEASE_EVIDENCE.md#release-candidate-checklist) for native and private checks. The synthetic checkpoint is evidence for that record, not a release decision.

1. Sync versions with `bun run bump-version -- <semver>` (updates `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`).
2. Fill [`../../.github/RELEASE_NOTES_TEMPLATE.md`](../../.github/RELEASE_NOTES_TEMPLATE.md) into the GitHub release description.
3. Confirm `bun run lint`, `bun run check`, `bun run test`, and `bun run test:e2e` are green on `main`.
4. Confirm the Bun packaging for each target: the Linux workflow builds a slim DEB and a standalone AppImage with embedded Bun. Other default installers are slim. To build an offline installer locally, use `tauri:build:embedded`.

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

For testing installers without signing or creating a release:

1. Open **Actions → Desktop build → Run workflow**, select the candidate ref, and leave **Run signing jobs when the required secrets are configured** unchecked.
2. Check that **Signing secrets present**, **macOS signed**, and **Windows signed** are skipped, then download the two unsigned artifacts. This does not create a tag or GitHub release.
3. Record the completed run and source commit alongside the installer smoke-test results. To test from source instead, run `bun install && bun run dev`, then enter Manual mode.

Signed / notarized installers remain maintainer-owned once secrets are configured.
