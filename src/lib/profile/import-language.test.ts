import { expect, it } from 'vitest';
import { detectProfileLanguage, profileLanguageBlock } from './import-language';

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
