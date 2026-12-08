import { expect, it } from 'vitest';
import { emptyProfile } from '$lib/domain/profile';
import {
	detectProfileLanguage,
	mappedProfileLanguageBlock,
	profileLanguageBlock
} from './import-language';

const English =
	'Built the release dashboard for the operations team and maintained it across three deployments.';
const Portuguese =
	'Desenvolveu a plataforma para o time de operações e manteve o serviço em produção.';

it.each([
	[English, 'en'],
	[Portuguese, 'pt'],
	[`Resumo\n${English}\nExperiência\nCompetências`, 'en'],
	[`Summary\n${Portuguese}\nExperience\nSkills`, 'pt'],
	[`${Portuguese}\n${English}`, 'mixed'],
	['Ana Example\nAngular, PostgreSQL, Open Source\nPlatform Engineer\nExample Cloud', 'unknown']
])('detects language in prose rather than names or UI headings (%s)', (text, expected) => {
	expect(detectProfileLanguage(text)).toBe(expected);
});

it('rejects the wrong, mixed, or unknown language without returning profile data', async () => {
	for (const [text, code] of [
		[English, 'profile_language_mismatch'],
		[`${Portuguese}\n${English}`, 'profile_language_mixed'],
		['SQL, AWS, API', 'profile_language_unknown']
	]) {
		const response = profileLanguageBlock(text, 'pt')!;
		expect(response.status).toBe(422);
		expect(await response.json()).toEqual(expect.objectContaining({ ok: false, code }));
	}
	expect(profileLanguageBlock(Portuguese, 'pt')).toBeUndefined();
});

it.each([
	[`${Portuguese}\n- Reduced delivery lead time.`, 'mixed'],
	[`${Portuguese}\n- Improved the dashboard.`, 'mixed'],
	[`${English}\n- Reduziu o tempo de espera.`, 'mixed'],
	[`${English}\n- Criou o painel.`, 'mixed'],
	[`${Portuguese}\nProject Atlas | ${English}`, 'mixed'],
	[`${Portuguese}\nteam@example.com | ${English}`, 'mixed'],
	[
		`${Portuguese}\nAWS | Google Cloud | Lead Time Dashboard | Build and Release\n- AWS Developer Associate`,
		'pt'
	],
	[`${Portuguese}\n- Reduziu delivery lead time.`, 'pt']
])('recognizes short or separated prose without counting tech labels (%s)', (text, expected) => {
	expect(detectProfileLanguage(text)).toBe(expected);
});

it('blocks mapped prose that contradicts an already verified source language', async () => {
	const mapped = emptyProfile({ identity: { fullName: 'Alex Exemplo' }, summary: English });
	const response = mappedProfileLanguageBlock(mapped, 'pt')!;
	expect(response.status).toBe(422);
	expect(await response.json()).toMatchObject({ code: 'profile_language_mixed' });
	expect(mappedProfileLanguageBlock(mapped, 'en')).toBeUndefined();
	expect(mappedProfileLanguageBlock(mapped, undefined)).toBeUndefined();
});
