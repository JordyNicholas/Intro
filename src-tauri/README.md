# Intro desktop (Tauri 2)

Wraps the SvelteKit UI. Browser remains the primary day-to-day loop (`bun run dev`).

## Prerequisites

- Rust toolchain + (Linux) WebKitGTK for `tauri build`
- Bun to **build** the app (`fetch:bun-sidecar` downloads a runtime into the package)

## Commands

```bash
bun run tauri:dev          # shell + Vite
bun run desktop:dev        # Vite with desktop env flags
bun run build:desktop      # adapter-node server
bun run package:studio-resources
bun run fetch:bun-sidecar  # ~100MB, gitignored
bun run tauri:build        # all of the above via beforeBuildCommand
```

`ensure_studio` prefers the **vendored Bun sidecar** + packaged studio, then system bun/node, then repo `studio:serve`. See [`docs/reference/desktop-packaging.md`](../docs/reference/desktop-packaging.md).

## Capabilities

- CLI via `window.__INTRO_DESKTOP__`
- OS keychain commands
- Packaged adapter-node studio + embedded Bun (`binaries/intro-bun-<triple>`)
