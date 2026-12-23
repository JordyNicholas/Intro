import { createServer } from 'node:http';
import { once } from 'node:events';
import { expect, it } from 'vitest';
import { POST } from '../../routes/api/revise/+server';
import { createApplication, emptyJobTarget } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { withReviewedFit } from '$lib/testing/fit-review';

const cases = [
	{
		lang: 'en' as const,
		original:
			'Used TypeScript to bring the nightly billing reconciliation time down from 12 minutes to 4 minutes.',
		shorter: 'Cut nightly billing reconciliation from 12 to 4 minutes with TypeScript.',
		unsafe: 'Cut nightly billing reconciliation from 12 to 4 seconds with TypeScript.',
		foreign: 'Cut payment processing from 12 to 4 minutes with TypeScript.',
		job: 'Platform Engineer\nRequirements\nExperience with TypeScript.'
	},
	{
		lang: 'pt' as const,
		original: 'Usei TypeScript para reduzir o tempo de conciliação de 12 minutos para 4 minutos.',
		shorter: 'Reduzi a conciliação de 12 para 4 minutos com TypeScript.',
		unsafe: 'Reduzi a conciliação de 12 para 4 segundos com TypeScript.',
		foreign: 'Reduzi os pagamentos de 12 para 4 minutos com TypeScript.',
		job: 'Engenheiro de Software\nRequisitos\nExperiência com TypeScript.'
	}
];

it.each(cases)(
	'requires a ready provider and preserves scoped facts in a real HTTP replay ($lang)',
	async (fixture) => {
		let reply = fixture.shorter;
		const contexts: string[] = [];
		const calls: Array<{ path: string | undefined; lang: string; selected: string }> = [];
		const server = createServer(async (req, res) => {
			let body = '';
			for await (const chunk of req) body += String(chunk);
			const context = JSON.parse(JSON.parse(body).messages[1].content);
			contexts.push(JSON.stringify(context));
			calls.push({ path: req.url, lang: context.lang, selected: context.selectedText });
			res.writeHead(200, { 'content-type': 'application/json' });
			res.end(
				JSON.stringify({ choices: [{ message: { content: JSON.stringify({ text: reply }) } }] })
			);
		});
		server.listen(0, '127.0.0.1');
		await once(server, 'listening');
		try {
			const address = server.address();
			if (!address || typeof address === 'string') throw new Error('Expected local TCP listener');
			const profile = emptyProfile({
				identity: { fullName: 'Example' },
				skills: ['TypeScript'],
				experience: [
					{ id: 'role', company: 'Example Studio', title: 'Engineer', bullets: [fixture.original] },
					{ id: 'other', company: 'Elsewhere', title: 'Engineer', bullets: [fixture.foreign] }
				]
			});
			const application = withReviewedFit(
				createApplication({
					job: emptyJobTarget({
						rawText: fixture.job,
						companyName: 'Example Studio',
						keywords: ['TypeScript']
					}),
					outputs: ['cv'],
					profileId: profile.id,
					lang: fixture.lang
				}),
				profile
			);
			const connection = {
				kind: 'api',
				provider: 'openai',
				status: 'ready',
				model: 'fixture',
				apiKey: 'fixture-not-real',
				baseUrl: `http://127.0.0.1:${address.port}/v1`
			};
			const post = async (settings: Record<string, unknown> | null) => {
				const response = await POST({
					request: new Request('http://localhost/api/revise', {
						method: 'POST',
						body: JSON.stringify({
							application,
							profile,
							connection: settings,
							lang: fixture.lang === 'en' ? 'pt' : 'en',
							documentKind: 'cv',
							action: 'shorten',
							selectedText: fixture.original
						})
					})
				} as never);
				return { status: response.status, data: await response.json() };
			};
			const missing = await post({ ...connection, apiKey: undefined });
			expect(missing).toMatchObject({
				status: 409,
				data: { ok: false, code: 'ai_provider_required' }
			});
			expect(missing.data).not.toHaveProperty('text');
			expect(calls).toHaveLength(0);
			const accepted = await post(connection);
			expect(accepted).toMatchObject({
				status: 200,
				data: { ok: true, via: 'llm', text: fixture.shorter }
			});
			reply = fixture.unsafe;
			const rejected = await post(connection);
			expect(rejected).toMatchObject({
				status: 200,
				data: { ok: true, via: 'unchanged', text: fixture.original, fallbackReason: 'ungrounded' }
			});
			reply = fixture.foreign;
			expect(await post(connection)).toMatchObject({
				status: 200,
				data: { ok: true, via: 'unchanged', text: fixture.original, fallbackReason: 'ungrounded' }
			});
			expect(contexts.every((context) => !context.includes(fixture.foreign))).toBe(true);
			expect(calls).toEqual(
				Array.from({ length: 3 }, () => ({
					path: '/v1/chat/completions',
					lang: fixture.lang,
					selected: fixture.original
				}))
			);
		} finally {
			server.closeAllConnections();
			await new Promise<void>((resolve) => server.close(() => resolve()));
		}
	}
);
