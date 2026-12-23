# AI integration scenarios — Intro

**Status:** Living guide (update when defaults or providers change)  
**Companions:** [`ai-connection.md`](./ai-connection.md) · [`../design/SOLUTION_DESIGN.md`](../design/SOLUTION_DESIGN.md) · [`../ROADMAP.md`](../ROADMAP.md)

Product UX for choosing a connection lives in `ai-connection.md`. This page is the **operator / developer** guide: how BYOK works today, which models to pick, and how to debug failures such as `model_not_found`.

---

## What is wired today

| Kind   | Provider                      | Status                                                                                                                |
| ------ | ----------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| API    | Gemini                        | Wired (`completeJson` + connection test)                                                                              |
| API    | OpenAI                        | Wired (Chat Completions + `json_object`)                                                                              |
| API    | OpenRouter                    | Wired (OpenAI-compatible + attribution headers)                                                                       |
| Local  | Ollama                        | Wired (`/api/tags` probe + `/api/chat` JSON)                                                                          |
| CLI    | Cursor / Gemini / Claude Code | Desktop when `INTRO_DESKTOP=1` / Tauri; else `external_blocked`. Cursor can list models via `GET /api/ai/cli-models`. |
| Manual | —                             | Works; deterministic generate (no LLM)                                                                                |
| Test   | `noop`                        | Fixtures / unit tests only                                                                                            |

Runtime path: wizard → `POST /api/ai/test` → `testConnection` → `resolveProvider` → adapter (`src/lib/ai/`).

---

## Scenario: Gemini free-tier API key (BYOK)

1. Create a key in [Google AI Studio](https://aistudio.google.com/apikey) (no billing required for free-tier models).
2. In Intro: **API → Google Gemini → paste key**.
3. On the **Model** step, keep the default or pick a suggested Flash id (see below).
4. Run **Test**. Confirm is unlocked only on `ok: true`.

### Recommended model ids (as of 2026-09)

| Model id                | When to use                                               |
| ----------------------- | --------------------------------------------------------- |
| `gemini-flash-latest`   | **Default.** Same alias as Google AI Studio’s sample curl |
| `gemini-3.5-flash-lite` | Pin a stable id; higher free-tier headroom                |
| `gemini-3.5-flash`      | Better quality; still free-tier eligible                  |
| `gemini-3.8-flash`      | Newest Flash; check AI Studio rate limits                 |

Do **not** use retired ids such as `gemini-2.0-flash` or `gemini-2.0-flash-lite` — Google shut them down (2026-06-01). They return HTTP 404 and Intro maps that to `model_not_found`.

### Smoke-test your key (AI Studio sample)

Intro’s connection test hits the same endpoint shape. Outside the app:

```bash
curl "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent" \
  -H 'Content-Type: application/json' \
  -H "X-goog-api-key: $GEMINI_API_KEY" \
  -X POST \
  -d '{
    "contents": [
      {
        "parts": [
          {
            "text": "Explain how AI works in a few words"
          }
        ]
      }
    ]
  }'
```

The adapter sends `X-goog-api-key` (not `?key=`) and uses your chosen model id in the path. For generate steps it also asks for JSON via `responseMimeType`.

List models for your key:

```bash
curl "https://generativelanguage.googleapis.com/v1beta/models" \
  -H "X-goog-api-key: $GEMINI_API_KEY"
```

Use the short id after `models/` (e.g. `gemini-flash-latest`). Intro also strips a leading `models/` if you paste the full resource name.

Default base URL (leave blank in the wizard unless you have a proxy):

`https://generativelanguage.googleapis.com/v1beta`

---

## Scenario: OpenAI (BYOK)

1. Create a key in [OpenAI platform](https://platform.openai.com/api-keys).
2. Intro: **API → OpenAI → paste key**.
3. Model default: `gpt-4.1-mini` (wizard suggestions available).
4. Run **Test**.

Default base URL: `https://api.openai.com/v1` (override only for proxies / Azure-compatible gateways that speak Chat Completions).

Adapter: `src/lib/ai/openai-compatible.ts` — `POST /chat/completions` with `response_format: { type: "json_object" }` and Bearer auth.

---

## Scenario: OpenRouter (BYOK)

1. Create a key at [OpenRouter](https://openrouter.ai/keys).
2. Intro: **API → OpenRouter → paste key**.
3. Model default: `openai/gpt-4.1-mini` (provider-prefixed ids).
4. Run **Test**.

Default base URL: `https://openrouter.ai/api/v1`. Intro sends `HTTP-Referer` / `X-Title` for OpenRouter attribution.

---

## Scenario: Ollama (local)

1. Install and run [Ollama](https://ollama.com); pull a model (`ollama pull llama3.2`).
2. Intro: **Local → Ollama → endpoint** (default `http://127.0.0.1:11434`).
3. Pick a model that appears on the daemon.
4. Run **Test** — Intro probes `/api/tags`, then a JSON chat ping via `/api/chat`.

Browser note: the connection test and generate calls run on the **SvelteKit server**, so Ollama must be reachable from the app host (fine for local `bun run dev`). Cross-origin browser→Ollama is not required for the current path.

Adapter: `src/lib/ai/ollama.ts`.

---

## Scenario: Manual only

Open Studio without configuring any connection to import, review, edit and export saved work. Choose **Manual only** in AI settings specifically for deterministic comparison; generate builds a basic CV/letter from profile + job + approved facts only when the Manual connection is explicitly selected. An absent, unready or failed AI connection does not switch to Manual or return replacement HTML. Previously saved drafts remain available to edit and export. Add a wired provider later via `/setup/ai` for tailored LLM output. The separately selected exact letter proof is locally rendered verbatim. With a working provider, AI may select bounded, fact-free opening and closing alternatives; all other text remains untouched. A rejected or unchanged selection does not replace the saved draft. Scoped AI rewrite, Shorten and Clarify also require a recognized, ready provider that can be resolved by the server; even explicit Manual does not run a rewrite. A missing or unresolved provider returns a connection-required error rather than a proposal. The application’s pinned language takes precedence over a rewrite request’s language fallback. Manual editing and export remain available offline. CV revisions send the selected passage as the only candidate evidence; other profile bullets and surrounding editor text are excluded from the model context. The API and preview reject copied foreign experience, leadership and education passages (including substantial literal fragments), and the original remains available. This local check is deliberately conservative; it does not establish semantic equivalence for arbitrary paraphrases.

---

## Scenario: CLI providers

Shared install, desktop flag, allow-external, and per-vendor notes (Cursor live models, Gemini CLI, Claude Code):

→ **[docs/howto/cli-providers.md](../howto/cli-providers.md)**

Quick path for Cursor:

1. Install Cursor CLI and run `agent login` (or set `CURSOR_API_KEY`).
2. Start Intro with desktop: `bun run tauri:dev` or `bun run desktop:dev`.
3. Wizard: **CLI → Cursor CLI** (allow-external on) → Model → **Refresh list** (or pick a suggested id) → **Test**.

Without desktop flags, tests return `external_blocked`. Connection test spawns via `invokeCliComplete` (same argv as `POST /api/ai/cli-complete`; `src/lib/ai/cli-invoke.ts`).

---

## Failure codes (connection test)

| `code`             | Typical cause                                 | What to do                                   |
| ------------------ | --------------------------------------------- | -------------------------------------------- |
| `model_not_found`  | Retired, misspelled, or not pulled (Ollama)   | Fix model id; for Ollama run `ollama pull …` |
| `unauthorized`     | Missing/invalid API key, or key restricted    | Regenerate key; retry                        |
| `unreachable`      | Network, bad base URL, daemon down, or outage | Check URL/endpoint; start Ollama; retry      |
| `timeout`          | Slow network or overloaded free tier          | Retry; try a smaller/faster model            |
| `invalid_json`     | Model replied but not `{"ok":true}`           | Retest; try another model                    |
| `external_blocked` | CLI kind in browser                           | Use API/Local, or wait for desktop shell     |

Confirm stays disabled until the test passes (except Manual only).

---

## Developer notes

- Port: `LlmProvider.completeJson` in `src/lib/domain/ai-connection.ts`.
- Gemini: `src/lib/ai/gemini.ts` (model helpers in `gemini-model.ts`).
- OpenAI / OpenRouter: `src/lib/ai/openai-compatible.ts`.
- Ollama: `src/lib/ai/ollama.ts`.
- Registry: `src/lib/ai/registry.ts` — add providers here without changing the wizard shell.
- Secrets: never log `apiKey`. Durable store holds only `secretRef`; keys live in `sessionStorage` (`secret-vault.ts`). Gemini uses `X-goog-api-key`; OpenAI-family uses `Authorization: Bearer`.
- When a default model id goes stale, update `DEFAULT_MODELS`, suggested-model lists, and this guide in the same change.
- CLI: `src/lib/ai/cli-invoke.ts` (argv + Cursor list parse) · `cli-spawn.ts` · `POST /api/ai/cli-complete` · `GET /api/ai/cli-models`.

Official catalogs: [Gemini models](https://ai.google.dev/gemini-api/docs/models) · [OpenAI models](https://platform.openai.com/docs/models) · [OpenRouter models](https://openrouter.ai/models) · [Ollama library](https://ollama.com/library) · Cursor CLI: `agent --list-models`.
