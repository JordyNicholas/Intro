# AI integration scenarios — Intro

**Status:** Living guide (update when defaults or providers change)  
**Companions:** [`ai-connection.md`](./ai-connection.md) · [`../design/SOLUTION_DESIGN.md`](../design/SOLUTION_DESIGN.md)

Product UX for choosing a connection lives in `ai-connection.md`. This page is the **operator / developer** guide: how BYOK works today, which models to pick, and how to debug failures such as `model_not_found`.

---

## What is wired today

| Kind   | Provider     | Status                                      |
| ------ | ------------ | ------------------------------------------- |
| API    | Gemini       | Wired (`completeJson` + connection test)    |
| API    | OpenAI       | Wizard only — adapter not wired yet         |
| API    | OpenRouter   | Wizard only — adapter not wired yet         |
| Local  | Ollama       | Wizard only — adapter not wired yet         |
| CLI    | *            | Desktop shell required; not wired in browser|
| Manual | —            | Works; deterministic generate (no LLM)  |
| Test   | `noop`       | Fixtures / unit tests only                  |

Runtime path: wizard → `POST /api/ai/test` → `testConnection` → `resolveProvider` → adapter (`src/lib/ai/`).

---

## Scenario: Gemini free-tier API key (BYOK)

1. Create a key in [Google AI Studio](https://aistudio.google.com/apikey) (no billing required for free-tier models).
2. In Intro: **API → Google Gemini → paste key**.
3. On the **Model** step, keep the default or pick a suggested Flash id (see below).
4. Run **Test**. Confirm is unlocked only on `ok: true`.

### Recommended model ids (as of 2026-09)

| Model id                 | When to use                                              |
| ------------------------ | -------------------------------------------------------- |
| `gemini-flash-latest`    | **Default.** Same alias as Google AI Studio’s sample curl |
| `gemini-3.5-flash-lite`  | Pin a stable id; higher free-tier headroom               |
| `gemini-3.5-flash`       | Better quality; still free-tier eligible                 |
| `gemini-3.8-flash`       | Newest Flash; check AI Studio rate limits                |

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

## Scenario: Manual only

Choose **Manual only** when you have no key yet or want to import/edit without an LLM. Studio opens; generate still builds a deterministic CV/letter from profile + job + approved facts. Add Gemini (or another wired provider) later via `/setup/ai` for tailored LLM output.

---

## Scenario: OpenAI / OpenRouter / Ollama / CLI

Wizard steps exist so the funnel stays stable, but connection tests currently return an actionable “not wired yet” (or desktop-gated) error. Prefer Gemini or Manual until those adapters ship. See adapter priority in `ai-connection.md`.

---

## Failure codes (connection test)

| `code`             | Typical cause                                      | What to do                                      |
| ------------------ | -------------------------------------------------- | ----------------------------------------------- |
| `model_not_found`  | Retired or misspelled model id                     | Switch to a current Flash id above              |
| `unauthorized`     | Missing/invalid API key, or key restricted         | Regenerate key in AI Studio; retry              |
| `unreachable`      | Network, bad base URL, or provider outage          | Check URL/proxy; retry                          |
| `timeout`          | Slow network or overloaded free tier               | Retry; try Flash-Lite                           |
| `invalid_json`     | Model replied but not `{"ok":true}`                | Retest; try another model                       |
| `external_blocked` | CLI kind in browser                                | Use API/Local, or wait for desktop shell        |

Confirm stays disabled until the test passes (except Manual only).

---

## Developer notes

- Port: `LlmProvider.completeJson` in `src/lib/domain/ai-connection.ts`.
- Gemini adapter: `src/lib/ai/gemini.ts` (model helpers in `gemini-model.ts`).
- Registry: `src/lib/ai/registry.ts` — add providers here without changing the wizard shell.
- Secrets: never log `apiKey`; Gemini uses the `X-goog-api-key` header (same as AI Studio).
- When Google retires a default model, update `DEFAULT_MODELS.gemini`, `GEMINI_SUGGESTED_MODELS`, and this table in the same change.

Official model catalog: [Gemini API models](https://ai.google.dev/gemini-api/docs/models).
