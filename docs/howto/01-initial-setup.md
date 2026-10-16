# Initial setup

Install tools and get the Intro source ready on your machine.

---

## Requirements

| Tool                          | Notes                                        |
| ----------------------------- | -------------------------------------------- |
| **[Bun](https://bun.sh)**     | Recommended runtime for install / run / test |
| **Git**                       | Clone the repository                         |
| **Node-compatible toolchain** | Optional fallback if Bun is unavailable      |

**Desktop shell (optional):** Rust toolchain + platform WebView deps — see [src-tauri/README](../../src-tauri/README.md) and [desktop packaging](../reference/desktop-packaging.md).

---

## Install Bun

### macOS / Linux / WSL

```bash
curl -fsSL https://bun.sh/install | bash
```

Restart the terminal (or source your shell config), then:

```bash
bun --version
```

### Windows (PowerShell)

```powershell
powershell -c "irm bun.sh/install.ps1 | iex"
```

Bun installs to `%USERPROFILE%\.bun\bin`. **Fully quit and reopen** the IDE (Cursor / VS Code) or terminal app so `PATH` reloads — a new tab alone is often not enough.

Verify:

```powershell
bun --version
```

If `bun` is still unknown but the binary exists:

```powershell
& "$env:USERPROFILE\.bun\bin\bun" --version

[System.Environment]::SetEnvironmentVariable(
  "Path",
  [System.Environment]::GetEnvironmentVariable("Path", "User") + ";$env:USERPROFILE\.bun\bin",
  [System.EnvironmentVariableTarget]::User
)
```

Then restart the IDE again.

---

## Clone and install dependencies

```bash
git clone https://github.com/JordyNicholas/Intro.git
cd Intro
bun install
```

---

## Next

- [Run the app](./02-run-the-app.md)
- [Configure AI](./03-configure-ai.md) (including [CLI providers](./cli-providers.md))
