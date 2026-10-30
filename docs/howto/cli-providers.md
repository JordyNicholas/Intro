# CLI providers — how to integrate

**Status:** Living guide  
**Companions:** [Configure AI](./03-configure-ai.md) · [ai-connection](../reference/ai-connection.md) · [ai-integration](../reference/ai-integration.md)

Intro can call a **local provider CLI** through the same `LlmProvider` port used for API and Ollama. Wizard shell stays the same: Kind → Provider → Connect → Model → Test → Confirm.

CLI adapters run only when the **desktop** capability is on (`INTRO_DESKTOP=1` or Tauri). In a plain browser tab the connection test returns `external_blocked`.

---

## Shared setup (all CLI providers)

These steps are the same whether you use Cursor, Gemini CLI, or Claude Code.

### 1. Run Intro with desktop capability

```bash
bun run tauri:dev
# or
bun run desktop:dev
```

Without that flag, `/api/ai/cli-complete` and `/api/ai/cli-models` refuse the request.

### 2. Install the CLI and put it on PATH

| Provider in Intro | Default binary | Fallbacks      |
| ----------------- | -------------- | -------------- |
| Cursor CLI        | `agent`        | `cursor-agent` |
| Gemini CLI        | `gemini`       | —              |
| Claude Code CLI   | `claude`       | —              |

After install, **fully quit and reopen** Cursor / VS Code / your terminal app so `PATH` reloads (same gotcha as Bun on Windows).

Then **restart** `bun run desktop:dev` from that fresh terminal so Intro inherits the same PATH.

**Windows:** if the wizard still shows `spawn … ENOENT` while `agent --list-models` works in PowerShell, Intro’s server process cannot see the binary. On **Connect**, set **Binary path** to the full path:

```powershell
(Get-Command agent).Source
```

Paste that value (often ends in `agent.cmd`), then **Refresh list** again.

### 3. Authenticate the CLI outside Intro

Intro does not store CLI vendor logins. Sign in with the vendor’s own command (examples below), then return to the wizard.

### 4. Allow prompts to leave the machine (when required)

Cursor and Claude Code send prompts to their cloud backends. The wizard enables **Allow prompts to leave this machine** for those providers. Leave it on for connection tests and generate.

Gemini CLI may stay local depending on how you configured it; still tick allow-external if your setup calls a remote API.

### 5. Pick a model and run Test

- Leave model blank only if the CLI has a sensible default (Intro still suggests defaults).
- Cursor: refresh the live list from `agent --list-models`, or pick a suggested id. Search, reorder (name / id / family), and page through long catalogs in the Model step.
- **Run test** must return `ok` before Confirm unlocks.

### 6. How Intro invokes the CLI

Intro builds a prompt that asks for **JSON only** matching a small schema, then spawns the binary non-interactively. The prompt is written to **stdin** (not argv), so quotes, newlines, and non-ASCII survive Windows `cmd.exe` quoting (`shell: false`):

| Provider    | Shape (simplified)                                                      |
| ----------- | ----------------------------------------------------------------------- |
| Cursor      | `agent -p --trust --output-format json --mode ask [--model id]` + stdin |
| Gemini CLI  | `gemini [-m id]` + stdin                                                |
| Claude Code | `claude -p [--model id]` + stdin                                        |

Adapters: `src/lib/ai/cli-invoke.ts`, `cli-spawn.ts`, `cli-provider.ts`. Wizard **Test** / generate call `invokeCliComplete` in-process; `POST /api/ai/cli-complete` remains for direct HTTP use.

---

## Cursor CLI

Official docs: [Installation](https://cursor.com/docs/cli/installation) · [Headless / print mode](https://cursor.com/docs/cli/headless) · [Parameters](https://cursor.com/docs/cli/reference/parameters).

### Install

**macOS / Linux / WSL**

```bash
curl https://cursor.com/install -fsS | bash
```

**Windows (PowerShell)**

```powershell
irm 'https://cursor.com/install?win32=true' | iex
```

Ensure `~/.local/bin` (or the Windows install dir) is on `PATH`. Verify:

```bash
agent --version
# legacy alias also works:
cursor-agent --version
```

### Sign in

```bash
agent login
# or for scripts:
export CURSOR_API_KEY=your_api_key_here
```

### List models for your account

```bash
agent --list-models
# or
agent models
```

In Intro’s AI wizard (desktop), open **CLI → Cursor CLI → Model** and use **Refresh list**. Intro calls `GET /api/ai/cli-models?provider=cursor-cli`, which runs the same flag and parses `id - Display Name` lines (ANSI stripped).

Suggested fallbacks when the list is empty (account / PATH / auth issues): `auto`, `composer-2.5`, `gpt-5.6-medium`, `claude-opus-5.5-medium`. Paste any id from `--list-models` if your plan differs.

### Smoke-test outside Intro

```bash
agent -p --output-format json --mode ask --model auto 'Reply with JSON only: {"ok":true}'
```

Then in Intro: **CLI → Cursor CLI** → allow external → pick model → **Run test**.

---

## Gemini CLI

1. Install Google’s Gemini CLI and authenticate per its docs (binary name `gemini`).
2. Intro: **CLI → Gemini CLI**.
3. Model suggestions include `gemini-2.5-flash` / `gemini-2.5-pro` (override with any id your CLI accepts).
4. **Run test**.

---

## Claude Code CLI

1. Install Anthropic’s Claude Code CLI (`claude` on PATH) and sign in.
2. Intro: **CLI → Claude Code CLI** (allow-external enabled).
3. Model aliases such as `sonnet` / `opus` are suggested; confirm with `claude --help` for your version.
4. **Run test**.

---

## Failure codes (CLI-specific)

| `code`                | Typical cause                                      | What to do                                                         |
| --------------------- | -------------------------------------------------- | ------------------------------------------------------------------ |
| `external_blocked`    | Browser without desktop flag, or allowExternal off | `tauri:dev` / tick allow-external                                  |
| `unreachable`         | Binary missing (ENOENT only) or other CLI failure  | Fix PATH, set **Binary path**, `agent login`, retest in a terminal |
| `cli_workspace_trust` | Cursor CLI asked to trust the folder               | Update CLI (`--trust` is documented) or accept trust in a terminal |
| `timeout`             | Slow first run or overloaded account               | Retry; try a faster model                                          |
| `invalid_json`        | CLI returned prose / wrong JSON shape              | Retest after pull; check **Provider response**; try another model  |
| `model_not_found`     | Id not on your plan                                | `agent --list-models` and pick a listed id                         |

---

## Non-goals

- Using Cursor **Cloud Agents** HTTP API as Intro’s chat-completions backend (see stack ADR / design docs).
- Running CLIs on a remote server as if they were local.
- Intro-hosted billing for Cursor / Claude / Gemini CLI usage.
