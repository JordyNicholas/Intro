import { describe, expect, it } from 'vitest';
import {
	aliasForms,
	isAmbiguousAlias,
	isRestrictedSkillForm,
	SKILL_ALIAS_GROUPS
} from './synonyms';

describe('SKILL_ALIAS_GROUPS', () => {
	it('maps JS/TS/K8s/Postgres/Node without aliasing Java to JavaScript', () => {
		expect(aliasForms('JS')).toContain('JavaScript');
		expect(aliasForms('TypeScript')).toContain('TS');
		expect(aliasForms('K8s')).toContain('Kubernetes');
		expect(aliasForms('PostgreSQL')).toContain('Postgres');
		expect(aliasForms('Node.js')).toContain('Node');
		expect(aliasForms('Java')).toEqual([]);
		expect(aliasForms('JavaScript')).not.toContain('Java');
		expect(SKILL_ALIAS_GROUPS.length).toBeGreaterThanOrEqual(5);
	});

	it('marks common-word forms as ambiguous / restricted', () => {
		expect(isAmbiguousAlias('Node')).toBe(true);
		expect(isAmbiguousAlias('Node.js')).toBe(false);
		expect(isAmbiguousAlias('NodeJS')).toBe(false);
		expect(isAmbiguousAlias('Go')).toBe(true);
		expect(isAmbiguousAlias('Golang')).toBe(false);
		expect(isAmbiguousAlias('C')).toBe(true);
		expect(isAmbiguousAlias('C++')).toBe(false);
		expect(isAmbiguousAlias('R')).toBe(true);
		expect(isAmbiguousAlias('Spring')).toBe(true);
		expect(isRestrictedSkillForm('JS')).toBe(true);
		expect(isRestrictedSkillForm('JavaScript')).toBe(false);
	});
});
