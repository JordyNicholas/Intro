import { describe, expect, it, vi } from 'vitest';
import type { CompleteJsonInput } from '$lib/domain/ai-connection';
import { resolveProvider } from '$lib/ai/registry';
import { POST } from './+server';

vi.mock('$lib/ai/registry', () => ({ resolveProvider: vi.fn() }));

const resumeText = [
	'Jane Costa',
	'Platform Engineer',
	'jane.costa@example.com',
	'+1 (202) 555-0112',
	'',
	'Skills',
	'TypeScript, SQL',
	'',
	'Worked with Ana Lima (ana.lima@example.com, +1 (202) 555-0148) on a dashboard.'
].join('\n');

async function ingest(assist: boolean) {
	const request = new Request('http://localhost/api/profile/ingest-paste', {
		method: 'POST',
		body: JSON.stringify({
			text: resumeText,
			assist,
			connection: { kind: 'local', provider: 'ollama', status: 'ready' }
		})
	});
	const response = await POST({ request } as Parameters<typeof POST>[0]);
	expect(response.ok).toBe(true);
	return response.json();
}

describe('profile paste assistance', () => {
	it('does not make a colleague the applicant or send parsed contact fields for cleanup', async () => {
		const requests: CompleteJsonInput[] = [];
		vi.mocked(resolveProvider).mockReturnValue({
			id: 'fixture',
			async completeJson<T>(input: CompleteJsonInput): Promise<T> {
				requests.push(input);
				return {
					identity: {
						fullName: 'Ana Lima',
						email: 'ana.lima@example.com',
						phone: '+1 (202) 555-0148',
						headline: 'Platform Engineer'
					},
					skills: ['TypeScript', 'SQL']
				} as T;
			}
		});
		const basic = await ingest(false);
		expect(basic.profile.identity).toMatchObject({
			fullName: 'Jane Costa',
			email: 'jane.costa@example.com'
		});
		expect(basic.profile.identity.phone).toContain('555-0112');
		const assisted = await ingest(true);
		expect(assisted).toMatchObject({
			via: 'llm',
			profile: {
				identity: { ...basic.profile.identity, headline: 'Platform Engineer' },
				skills: ['TypeScript', 'SQL']
			}
		});
		expect(requests).toHaveLength(1);
		const user = requests[0].messages.find((message) => message.role === 'user');
		const context = JSON.parse(user!.content);
		expect(context.partialProfile.identity).not.toHaveProperty('fullName');
		expect(context.partialProfile.identity).not.toHaveProperty('email');
		expect(context.partialProfile.identity).not.toHaveProperty('phone');
	});
});

it('blocks a language mismatch before resolving or contacting the provider', async () => {
	vi.mocked(resolveProvider).mockClear();
	const request = new Request('http://localhost/api/profile/ingest-paste', {
		method: 'POST',
		body: JSON.stringify({
			text: 'Jane Example\nBuilt the dashboard for the city and maintained the tools used by the team.',
			assist: true,
			profileLang: 'pt',
			connection: { kind: 'local', provider: 'ollama', status: 'ready' }
		})
	});
	const response = await POST({ request } as Parameters<typeof POST>[0]);
	expect(response.status).toBe(422);
	expect(await response.json()).toEqual({
		ok: false,
		code: 'profile_language_mismatch',
		detectedLanguage: 'en'
	});
	expect(resolveProvider).not.toHaveBeenCalled();
});

it('blocks a short foreign accomplishment in Manual mode before returning the mapped profile', async () => {
	const lines = [
		'Alex Exemplo',
		'Resumo',
		'Desenvolveu a plataforma para o time de operações e manteve o serviço em produção.',
		'Experiência',
		'Engenheiro de plataforma',
		'Blue Workshop | Curitiba, Brasil | Jan 2020 - Jan 2024',
		'- Implementou a melhoria para o atendimento e reduziu o tempo de espera.',
		'- Reduced delivery lead time.',
		'Competências',
		'TypeScript'
	];
	const request = new Request('http://localhost/api/profile/ingest-paste', {
		method: 'POST',
		body: JSON.stringify({ text: lines.join('\n'), source: 'cv', profileLang: 'pt' })
	});
	const response = await POST({ request } as Parameters<typeof POST>[0]);
	expect(response.status).toBe(422);
	expect(await response.json()).toEqual({
		ok: false,
		code: 'profile_language_mixed',
		detectedLanguage: 'mixed'
	});
});
