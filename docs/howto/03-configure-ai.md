# Configure AI

Intro does not sell model access. Bring an API key, a local daemon, or a provider CLI for AI-tailored drafts. Saved work can be opened without a connection.

From the welcome page, choose **Configure AI** to connect a provider, or **Open studio** to import, review, edit and export saved work without selecting a provider. Choose **Manual comparison** only if you explicitly want a deterministic draft, then **Enter studio** to save that choice. The Manual shortcut does not replace an existing connection.

---

## Modes

| Mode       | When to use                                      | Environment                          |
| ---------- | ------------------------------------------------ | ------------------------------------ |
| **API**    | Gemini, OpenAI, or OpenRouter with your own key  | Browser or desktop                   |
| **Local**  | Ollama on a machine the studio can reach         | Browser or desktop                   |
| **CLI**    | Spawn a local agent CLI (Cursor, Gemini, Claude) | **Desktop only** (`INTRO_DESKTOP=1`) |
| **Manual** | No LLM; deterministic drafts only                | Anywhere                             |

Use **Test connection** before leaving the wizard. Confirm stays locked until the test passes (except Manual).

- Browser: API keys live in `sessionStorage` for the tab session.
- Desktop: OS keychain when configured.

Architecture: [ai-connection](../reference/ai-connection.md). Operator scenarios (BYOK, models, failures): [ai-integration](../reference/ai-integration.md).

---

## Quick picks

### API (Gemini free tier)

1. Create a key in [Google AI Studio](https://aistudio.google.com/apikey).
2. Wizard: **API → Google Gemini → paste key**.
3. Keep `gemini-flash-latest` (or another suggested Flash id).
4. **Run test** → **Enter studio**.

### Local (Ollama)

1. Install [Ollama](https://ollama.com) and `ollama pull llama3.2`.
2. Wizard: **Local → Ollama** (default endpoint `http://127.0.0.1:11434`).
3. Pick a model from the live list (or a suggested pull).
4. **Run test**.

### CLI

Shared install / desktop / allow-external steps plus Cursor, Gemini CLI, and Claude Code notes:

→ **[CLI providers how-to](./cli-providers.md)**

Cursor users: the Model step can refresh **live models** from `agent --list-models` when the desktop shell is on.

### Manual only

Choose **Manual only** to generate deterministic comparison drafts with no LLM. Import, review, editing and exporting saved documents do not require this choice. Return to `/setup/ai` for AI tailoring.

---

## Troubleshooting

| Symptom               | Try                                                                                                                                                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connection test fails | Key, model id, endpoint; see [failure codes](../reference/ai-integration.md)                                                                                                        |
| `external_blocked`    | CLI in browser — use `tauri:dev` / `INTRO_DESKTOP=1`                                                                                                                                |
| CLI not found         | Binary on `PATH`, or set binary path; fully restart the IDE after installing the CLI. `CLI not found` is only for spawn ENOENT — a Workspace Trust prompt is `cli_workspace_trust`. |

---

## Next

- [Use the app](./04-use-the-app.md)
- [CLI providers](./cli-providers.md)
