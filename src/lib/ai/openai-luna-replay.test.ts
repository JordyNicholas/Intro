import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { type AiConnection } from '$lib/domain/ai-connection';
import { POST as connectionTest } from '../../routes/api/ai/test/+server';
import { POST as revise } from '../../routes/api/revise/+server';
import { createApplication, type JobTarget } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { withReviewedFit } from '$lib/testing/fit-review';
import { createCredentialVault, type SecretStore } from './secret-vault';

const oldModel = 'gpt-4.1-mini';
const model = 'gpt-6-luna';
const original =
	'Used TypeScript to bring the nightly billing reconciliation time down from 12 minutes to 4 minutes.';
const shortened = 'Cut nightly billing reconciliation from 12 to 4 minutes with TypeScript.';
let rewriteReply: string;
const requests: { url: string; body: Record<string, unknown> }[] = [];
function connection(overrides: Partial<AiConnection> = {}): AiConnection {
	return {
		kind: 'api',
		provider: 'openai',
		apiKey: 'TEST_NOT_REAL',
		status: 'ready',
		model,
		...overrides
	};
}
async function post(fn: typeof connectionTest | typeof revise, body: unknown) {
	const request = new Request('http://localhost/test', {
		method: 'POST',
		body: JSON.stringify(body)
	});
	const response = await fn({ request } as never);
	return { status: response.status, data: await response.json() };
}
beforeEach(() => {
	rewriteReply = shortened;
	requests.length = 0;
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: string, init: RequestInit) => {
			const url = String(input);
			if (
				![
					'https://api.openai.com/v1/chat/completions',
					'https://openrouter.ai/api/v1/chat/completions',
					'https://custom.example/v1/chat/completions'
				].includes(url)
			)
				throw new Error('Unexpected destination');
			const body = JSON.parse(String(init.body));
			requests.push({ url, body });
			if (
				url === 'https://api.openai.com/v1/chat/completions' &&
				body.model === model &&
				body.temperature !== undefined &&
				body.reasoning_effort !== 'none'
			) {
				return Response.json(
					{
						error: {
							code: 'unsupported_parameter',
							message: 'temperature not supported with default reasoning'
						}
					},
					{ status: 400 }
				);
			}
			const result = JSON.stringify(
				body.messages.some((m: { content: string }) => m.content.includes(original))
					? { text: rewriteReply }
					: { ok: true }
			);
			return Response.json({ choices: [{ message: { content: result } }] });
		})
	);
});
afterEach(() => vi.unstubAllGlobals());

it('passes Run test for a fresh, explicitly selected Luna connection', async () => {
	const result = await post(connectionTest, connection({ status: 'needs_setup' }));
	expect(result).toMatchObject({ status: 200, data: { ok: true, model } });
	expect(requests[0]?.body).toMatchObject({
		model,
		temperature: 0,
		reasoning_effort: 'none',
		response_format: { type: 'json_object' }
	});
});

it('keeps the saved model until the user retests and saves their chosen replacement', async () => {
	const values = new Map<string, string>();
	const secrets: SecretStore = {
		getItem: (key) => values.get(key) ?? null,
		setItem: (key, value) => {
			values.set(key, value);
		},
		removeItem: (key) => {
			values.delete(key);
		}
	};
	const durable = new Map<string, string>();
	const vault = createCredentialVault({
		durable: {
			getItem: (key) => durable.get(key) ?? null,
			setItem: (key, value) => {
				durable.set(key, value);
			},
			removeItem: (key) => {
				durable.delete(key);
			}
		},
		session: secrets
	});
	const initial = connection({ model: oldModel, apiKey: undefined });
	const persisted = vault.save(initial);
	expect(persisted.apiKey).toBeUndefined();
	expect(vault.load()?.apiKey).toBeUndefined();
	vault.save(connection({ model: oldModel, apiKey: 'TEST_NOT_REAL' }));
	const loaded = vault.load()!;
	expect(loaded.model).toBe(oldModel);
	expect((await post(connectionTest, loaded)).data).toMatchObject({ ok: true, model: oldModel });
	expect(requests[0]?.body).not.toHaveProperty('reasoning_effort');
	const explicitChange = { ...loaded, model };
	expect((await post(connectionTest, explicitChange)).data).toMatchObject({ ok: true, model });
	expect(vault.load()?.model).toBe(oldModel);
	vault.save(explicitChange);
	expect(vault.load()?.model).toBe(model);
});

it.each(['openrouter', 'custom'] as const)('preserves %s provider payload', async (kind) => {
	const conn = connection(
		kind === 'openrouter'
			? { provider: 'openrouter', model: 'openai/gpt-6-luna' }
			: { baseUrl: 'https://custom.example/v1' }
	);
	expect((await post(connectionTest, conn)).data.ok).toBe(true);
	expect(requests[0]?.body).not.toHaveProperty('reasoning_effort');
	expect(requests[0]?.body.temperature).toBe(0);
});

it('passes a saved Luna connection through Shorten while retaining the duration guard', async () => {
	const job: JobTarget = {
		source: 'paste',
		jobTitle: 'Platform Engineer',
		companyName: 'Acme',
		keywords: ['TypeScript'],
		rawText: 'Platform Engineer\nRequired: TypeScript'
	};
	const profile = emptyProfile({
		identity: { fullName: 'Example' },
		skills: ['TypeScript'],
		experience: [{ id: 'role', company: 'Northline', title: 'Engineer', bullets: [original] }]
	});
	const application = withReviewedFit(
		createApplication({ job, outputs: ['cv'], profileId: profile.id, lang: 'en' }),
		profile
	);
	const payload = {
		application,
		profile,
		connection: connection(),
		documentKind: 'cv',
		action: 'shorten',
		selectedText: original
	};
	expect(await post(revise, payload)).toMatchObject({
		status: 200,
		data: { ok: true, text: shortened, via: 'llm' }
	});
	rewriteReply = shortened.replace('minutes', 'seconds');
	expect(await post(revise, payload)).toMatchObject({
		status: 200,
		data: { ok: true, text: original, via: 'unchanged' }
	});
});

it('rejects a base URL containing credential material before calling the provider', async () => {
	const result = await post(
		connectionTest,
		connection({ baseUrl: 'https://fixture.example/v1?token=fixture-url-value' })
	);
	expect(result.status).toBe(422);
	expect(result.data).toMatchObject({ ok: false, code: 'invalid_url' });
	expect(JSON.stringify(result.data)).not.toContain('fixture-url-value');
	expect(requests).toHaveLength(0);
});
