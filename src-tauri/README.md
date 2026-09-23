# Intro desktop (Tauri 2)

Wraps the SvelteKit UI. Browser remains the primary day-to-day loop (`bun run dev`).

## Prerequisites

- Rust toolchain (`rustc` / `cargo`, recent stable)
- Linux: WebKitGTK (`libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, …) for `tauri build`
- Bun

## Commands

```bash
# Dev shell (starts Vite on :4317, unlocks CLI + keychain commands)
bun run tauri:dev

# Env-flag desktop without compiling Rust (CLI + durable secret cache)
bun run desktop:dev

# Package installers (unsigned)
bun run tauri:build
```

Packaged apps open `desktop-ui/` first, which polls `http://127.0.0.1:4317` and navigates when the studio is up. See [`docs/reference/desktop-packaging.md`](../docs/reference/desktop-packaging.md) for signing later.

## Capabilities

- Sets `window.__INTRO_DESKTOP__` so `readDesktopCapabilities()` enables CLI
- OS keychain commands: `keychain_get` / `keychain_set` / `keychain_delete` (via the `keyring` crate)
- API keys use `secretRef: "keychain"` in the desktop runtime; browser keeps `sessionStorage`

## Notes

- Code signing / notarization is intentionally out of scope in-repo (configure via CI secrets when needed).
