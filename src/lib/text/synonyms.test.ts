import { describe, expect, it } from 'vitest';
import { aliasForms, SKILL_ALIAS_GROUPS } from './synonyms';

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
});
