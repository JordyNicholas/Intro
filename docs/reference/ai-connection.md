# AI connection — Intro

**Status:** Locked for v1  
**Rule:** AI-backed steps run only after a configured connection passes a **test**, or the user explicitly chooses **Manual only** (no generate).

Companion: [`branding.md`](./branding.md) · [`ai-integration.md`](./ai-integration.md) · [`../design/SOLUTION_DESIGN.md`](../design/SOLUTION_DESIGN.md)

**Operator guide:** for BYOK setup, free-tier Gemini model ids, and `model_not_found` troubleshooting, see [`ai-integration.md`](./ai-integration.md).

---

## Why user-configured AI

Intro does not sell model access. The user brings:

- an **API** key (BYOK),
- a **local** daemon (e.g. Ollama), or
- a **provider CLI** already installed on their machine.

That keeps cost and vendor choice with the user and matches desktop-first execution (CLIs and localhost daemons cannot run inside a bare browser tab).

---

## Standard wizard (all kinds)

One shell, kind-specific middle step. Do not invent a different funnel per vendor.

| Step | ID         | Purpose                                                |
| ---- | ---------- | ------------------------------------------------------ |
| 1    | `kind`     | Choose **API** · **Local** · **CLI** · **Manual only** |
| 2    | `provider` | Choose provider filtered by kind                       |
| 3    | `connect`  | Kind-specific credentials / path / endpoint            |
| 4    | `model`    | Model id (picker or free text)                         |
| 5    | `test`     | Run connection test (`completeJson` ping)              |
| 6    | `confirm`  | Persist `AiConnection` → enter studio                  |

**Manual only** skips steps 2–5 and stores `kind: "manual"`. LLM generate is unavailable; **deterministic** CV/letter build still runs so the studio flow stays usable.

### Shared UX rules

- Same progress indicator and success/fail screens for every kind.
- Secrets never in query strings or client logs.
- Desktop: use the OS keychain through the existing Tauri bridge when it acknowledges a scoped credential. If unavailable, keep the key in the session (or memory when session storage is restricted), not durable browser storage. **Browser:** session-only keys; public connection metadata in `localStorage`. Re-enter the key after a new session if the matching keychain entry is unavailable.
- Failures are actionable (“Ollama not reachable”, “CLI not on PATH”, “401 invalid key”).
- Status chip in chrome after success: `Connected · {provider} · {model}` or `Manual only` or `Needs setup` (append `· re-enter key` when the session secret is missing).
- Studio **AI** nav re-opens `/setup/ai`; changing connection must not wipe Profile or Applications.
- **Ollama model step:** `GET /api/ai/ollama-models?endpoint=…` proxies the daemon’s `/api/tags` so the wizard lists installed models (with suggested pulls as fallback).
- **Cursor CLI model step:** `GET /api/ai/cli-models?provider=cursor-cli` runs `agent --list-models` (desktop only) and falls back to suggested ids.

---

## Canonical connect fields by kind

### API (`kind: "api"`)

| Field      | Required | Notes                                                |
| ---------- | -------- | ---------------------------------------------------- |
| `provider` | yes      | `openai` \| `gemini` \| `openrouter` \| (extensible) |
| `apiKey`   | yes      | Secret                                               |
| `baseUrl`  | no       | Override; empty = provider default                   |
| `model`    | yes      | e.g. `gpt-4.1-mini`, `gemini-flash-latest`           |

**Test:** authenticated JSON completion with a tiny fixed schema `{ "ok": true }`.

**v1 providers:** Gemini, OpenAI, OpenRouter. Anthropic adapter may exist later; not required.

### Local (`kind: "local"`)

| Field      | Required | Notes                                               |
| ---------- | -------- | --------------------------------------------------- |
| `provider` | yes      | `ollama` (v1); LM Studio-compatible later if needed |
| `endpoint` | yes      | Default `http://127.0.0.1:11434`                    |
| `model`    | yes      | Must exist on the daemon                            |

**Test:** reachability (e.g. Ollama `/api/tags`) + tiny generate/chat JSON.

### CLI (`kind: "cli"`)

| Field           | Required | Notes                                              |
| --------------- | -------- | -------------------------------------------------- |
| `provider`      | yes      | `gemini-cli` \| `cursor-cli` \| `claude-code` \| … |
| `binaryPath`    | no       | Empty = auto-detect on `PATH` / known install dirs |
| `model`         | no       | Empty = CLI default                                |
| `allowExternal` | depends  | Required when excerpts/prompts leave the machine   |

**Test:** non-interactive invoke (`-p` / headless) with the prompt on stdin (never argv); parse strict JSON; surface timeout/PATH errors.

CLI adapters run in the **desktop/local runtime**, never in the browser alone.

### Manual (`kind: "manual"`)

No connect fields. Studio works; LLM path is off. Generate uses the deterministic builder (same fallback as when a provider fails). Revisit `/setup/ai` to add a key.

---

## Connection test contract

```ts
type ConnectionTestResult =
	| { ok: true; latencyMs: number; model: string }
	| {
			ok: false;
			code: string;
			message: string;
			summary?: { en: string; pt: string };
			detail?: string;
	  };
```

| `code` (examples)     | Meaning                                     |
| --------------------- | ------------------------------------------- |
| `unreachable`         | Endpoint / daemon / binary missing (ENOENT) |
| `cli_workspace_trust` | Cursor CLI workspace-trust prompt           |
| `unauthorized`        | Bad API key                                 |
| `model_not_found`     | Model id unknown                            |
| `invalid_json`        | Request body was not JSON (routes only)     |
| `schema_invalid`      | Model returned non-JSON / failed schema     |
| `timeout`             | Exceeded timeout                            |
| `external_blocked`    | CLI needs `allowExternal`                   |

Confirm is **disabled** until `ok: true` (except Manual only).

---

## Persisted shape

```ts
type AiConnection = {
	kind: 'api' | 'local' | 'cli' | 'manual';
	provider: string; // "manual" | "gemini" | "ollama" | "cursor-cli" | …
	model?: string;
	baseUrl?: string;
	endpoint?: string;
	binaryPath?: string;
	allowExternal?: boolean;
	/** Secret material — browser: sessionStorage via secretRef "session"; never durable localStorage */
	secretRef?: string;
	apiKey?: string; // in-memory / session only after hydrate
	testedAt?: string; // ISO
	status: 'ready' | 'needs_setup' | 'manual';
};
```

Runtime resolution: `resolveProvider(connection) → LlmProvider | null`  
(`null` / manual / missing session key → tailor use cases use **deterministic** fallback).

Persistence: see the [credential storage boundary](./credential-storage.md). The public metadata is explicitly projected; the session/keychain record is bound to the local connection owner and is not mirrored.

---

## Where this sits in the product flow

```text
Landing → /setup/ai (this wizard) → test pass → Core studio
                                              ↘ Manual only → Core studio (deterministic generate)
```

Core studio AI steps (ingest assist, company extract, tailor CV/letter) all call the same `LlmProvider` port. Prompt modules stay vendor-agnostic; only the adapter changes.

---

## v1 adapter priority

1. `noop` (tests / fixtures) — **wired**
2. Gemini API (BYOK) — **wired**
3. OpenAI / OpenRouter (BYOK) — **wired**
4. Ollama (local) — **wired**
5. CLI adapters (Gemini CLI, Cursor CLI, Claude Code) when desktop runtime exists — **wired** (`cli-invoke` + spawn; Cursor model list via `--list-models`)

Expand the registry without changing the wizard shell.

---

## Non-goals

- Intro-hosted multi-tenant model billing in v1
- Using Cursor Cloud Agents API as the app’s chat-completions backend
- Running user CLIs on a remote server as if they were local
- Trusting prompts alone for anti-hallucination (validators remain mandatory — see solution design)
