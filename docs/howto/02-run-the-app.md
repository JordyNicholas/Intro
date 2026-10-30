# Run the app

Start Intro after [initial setup](./01-initial-setup.md).

---

## Browser / local server

```bash
bun run dev
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317).

```text
Landing → Configure AI → Profile → Templates → Application → Generate → Edit → Export
```

Dev-only visual grid of real components × state × theme: [visual harness](../reference/visual-harness.md) at `/dev/harness`. Production and Tauri release return 404.

Useful checks:

```bash
bun run check
bun run test
bun run lint
```

---

## Desktop shell (CLI + keychain)

CLI providers (Cursor, Gemini CLI, Claude Code) need the desktop capability flag. Prefer the Tauri shell:

```bash
bun run tauri:dev
```

Or mark a server process as desktop without the full shell:

```bash
bun run desktop:dev
```

The script sets `INTRO_DESKTOP=1` and `INTRO_DATABASE_URL=file:./data/intro.db` on every OS (Windows cmd cannot parse the Unix `FOO=bar cmd` form).

`desktop:dev` also enables optional durable sync at `./data/intro.db`. Intro creates the `data/` folder on first open if it is missing.

Packaged installers: [desktop packaging](../reference/desktop-packaging.md). Releases: [release checklist](../reference/release-checklist.md).

---

## Fast demo path

1. **Configure AI** → Manual only (no key needed).
2. **Profile** → Load John Doe sample (or import a PDF).
3. **Templates** → choose a model.
4. **New application** → paste a job → Generate → Edit → Export.

---

## Next

- [Configure AI](./03-configure-ai.md)
- [Use the app](./04-use-the-app.md)
