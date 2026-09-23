# Intro desktop (Tauri 2)

Wraps the SvelteKit UI. Browser remains the primary day-to-day loop (`bun run dev`).

## Prerequisites

- Rust toolchain (`rustc` / `cargo`, recent stable)
- Linux: WebKitGTK (`libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, …) for `tauri build`
- Bun on `PATH` (required for `ensure_studio` sidecar spawn)

## Commands

```bash
# Dev shell (starts Vite on :4317, unlocks CLI + keychain commands)
bun run tauri:dev

# Env-flag desktop without compiling Rust (CLI + durable secret cache)
bun run desktop:dev

# Studio process used by the packaged shell
bun run studio:serve

# Package installers (unsigned)
bun run tauri:build
```

Packaged apps call `ensure_studio` (spawn `studio:serve` from the checkout when needed), then open `:4317`. Set `INTRO_REPO_ROOT` if the binary cannot find the repo. See [`docs/reference/desktop-packaging.md`](../docs/reference/desktop-packaging.md).

## Capabilities

- Sets `window.__INTRO_DESKTOP__` so `readDesktopCapabilities()` enables CLI
- OS keychain commands: `keychain_get` / `keychain_set` / `keychain_delete` (via the `keyring` crate)
- `ensure_studio` spawns `bun run studio:serve` when `:4317` is down
- API keys use `secretRef: "keychain"` in the desktop runtime; browser keeps `sessionStorage`

## Notes

- Code signing / notarization is intentionally out of scope in-repo (configure via CI secrets when needed).
