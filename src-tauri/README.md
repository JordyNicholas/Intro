# Intro desktop (Tauri 2)

Wraps the SvelteKit UI. Browser remains the primary day-to-day loop (`bun run dev`).

## Prerequisites

- Rust toolchain (`rustc`, `cargo`)
- Linux: WebKitGTK (`libwebkit2gtk-4.1-dev` and friends) for `tauri build`
- Bun

## Commands

```bash
# Dev shell (starts Vite on :4317, unlocks CLI + keychain commands)
bun run tauri:dev

# Env-flag desktop without compiling Rust (CLI + durable secret cache)
bun run desktop:dev

# Package installers (unsigned). Requires a prior or in-command `bun run build`.
bun run tauri:build
```

## Capabilities

- Sets `window.__INTRO_DESKTOP__` so `readDesktopCapabilities()` enables CLI
- OS keychain commands: `keychain_get` / `keychain_set` / `keychain_delete` (via the `keyring` crate)
- API keys use `secretRef: "keychain"` in the desktop runtime; browser keeps `sessionStorage`

## Notes

- `frontendDist` points at SvelteKit client assets (`.svelte-kit/output/client`). Full SSR API routes still need the Bun/Vite server in `tauri:dev` / `desktop:dev`. Packaged builds are a thin shell over client assets — prefer `tauri:dev` for the complete studio path until a sidecar server ships.
- Code signing / notarization is intentionally out of scope here.
