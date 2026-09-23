# Intro desktop (Tauri 2)

Wraps the SvelteKit UI. Browser remains the primary day-to-day loop (`bun run dev`).

## Prerequisites

- Rust toolchain (`rustc` / `cargo`, recent stable)
- Linux: WebKitGTK (`libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, …) for `tauri build`
- **Bun or Node** on `PATH` to run the packaged adapter-node studio

## Commands

```bash
# Dev shell (starts Vite on :4317, unlocks CLI + keychain commands)
bun run tauri:dev

# Env-flag desktop without compiling Rust
bun run desktop:dev

# Production-like Node server (adapter-node)
bun run build:desktop
bun run package:studio-resources   # → src-tauri/resources/studio
bun run studio:serve

# Package installers (builds + packs studio, then tauri build)
bun run tauri:build
```

`ensure_studio` prefers packaged `resources/studio`, then repo `studio:serve`. See [`docs/reference/desktop-packaging.md`](../docs/reference/desktop-packaging.md).

## Capabilities

- `window.__INTRO_DESKTOP__` → CLI adapters
- OS keychain: `keychain_get` / `keychain_set` / `keychain_delete`
- Packaged studio server (adapter-node) bundled into installers
- `secretRef: "keychain"` on desktop; browser keeps `sessionStorage`

## Notes

- Signing uses GitHub Actions secrets only (see packaging doc).
