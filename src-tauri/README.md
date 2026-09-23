# Intro desktop (Tauri)

Minimal Tauri 2 scaffold. Requires a Rust toolchain to build.

```bash
# From repo root, with Rust + Tauri CLI installed:
export INTRO_DESKTOP=1
export INTRO_DATABASE_URL=file:./data/intro.db
bun run dev   # or tauri dev once wired
```

Capability flag: set `INTRO_DESKTOP=1` so CLI adapters and `/api/ai/cli-complete` unlock.

Full `tauri.conf.json` / Cargo project can be generated with `bunx create-tauri-app` and pointed at `http://127.0.0.1:4317` for dev.
