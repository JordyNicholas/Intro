import { describe, expect, it } from 'vitest';
import { unglueSkillCategories } from './skills';

describe('unglueSkillCategories', () => {
	it('does not glue a category label onto the previous skill', () => {
		const skills = unglueSkillCategories([
			'AWS SDK Bancos de Dados PostgreSQL',
			'DynamoDB Ferramentas e Plataformas Git',
			'SonarQube Metodologias Agile'
		]);
		expect(skills.join('\n')).not.toMatch(/AWS SDK Bancos de Dados/);
		expect(skills.join('\n')).not.toMatch(/DynamoDB Ferramentas/);
		expect(skills.join('\n')).not.toMatch(/SonarQube Metodologias/);
		expect(skills).toContain('Bancos de Dados: PostgreSQL');
		expect(skills).toContain('Ferramentas e Plataformas: Git');
		expect(skills).toContain('Metodologias: Agile');
	});

	it('does not split a word that merely starts with a category label', () => {
		expect(unglueSkillCategories(['AWS (Lambda, API Gateway, CloudFormation)'])).toEqual([
			'AWS (Lambda, API Gateway, CloudFormation)'
		]);
	});

	it('keeps an existing category line intact', () => {
		expect(unglueSkillCategories(['Linguagens: TypeScript, JavaScript'])).toEqual([
			'Linguagens: TypeScript, JavaScript'
		]);
	});
});
