# Intro desktop (Tauri 2)

Wraps the SvelteKit UI. Browser remains the primary day-to-day loop (`bun run dev`).

## Prerequisites

- Rust toolchain + (Linux) WebKitGTK for `tauri build`
- Bun to **build** the app (runtime for packaged studio is lazy-downloaded unless you embed)

## Commands

```bash
bun run tauri:dev            # shell + Vite
bun run desktop:dev          # Vite with desktop env flags
bun run build:desktop        # adapter-node server
bun run package:studio-resources
bun run fetch:bun-sidecar    # ~100MB, gitignored (embed builds only)
bun run tauri:build          # studio only; Bun on first launch
bun run tauri:build:embedded # studio + vendored Bun sidecar
```

`ensure_studio` prefers optional sidecar → app-data Bun cache (download) → system bun/node → repo `studio:serve`. See [`docs/reference/desktop-packaging.md`](../docs/reference/desktop-packaging.md).

## Capabilities

- CLI via `window.__INTRO_DESKTOP__`
- OS keychain commands
- Packaged adapter-node studio; Bun via lazy cache or optional embed
