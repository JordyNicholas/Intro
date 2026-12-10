import { describe, expect, it } from 'vitest';
import { emptyJobTarget } from '$lib/domain/application';
import { fnv1aHex, fnv1aHexUtf16 } from '$lib/ai/prompts/hash';
import {
	JOBSPEC_EXCERPT_CHARS,
	JOBSPEC_KEYWORD_CHARS,
	JOBSPEC_KEYWORD_MAX,
	JOBSPEC_MUST_HAVE_CHARS,
	deriveApplicationJobSpec,
	isJobSpecStale,
	jobSourceHash,
	normalizeExcerpt,
	normalizeKeywords,
	normalizeMustHave,
	resolveApplicationJobSpec,
	resolvePromptJobSpec,
	shouldPersistResolvedJobSpec
} from './application-job-spec';

const POSTING = `
Backend Engineer
Northwind Labs — Remote

Requirements:
- Java
- Spring Boot
- REST
`.trim();

const CHANGED = `${POSTING}

Also required:
- TypeScript
`.trim();

function job(rawText: string) {
	return emptyJobTarget({
		source: 'paste',
		rawText,
		companyName: 'Northwind Labs',
		jobTitle: 'Backend Engineer',
		keywords: []
	});
}

describe('application JobSpec resolve', () => {
	it('hashes JobTarget.rawText with FNV-1a', () => {
		expect(jobSourceHash(POSTING)).toBe(fnv1aHex(POSTING));
		expect(jobSourceHash(POSTING)).not.toBe(jobSourceHash(CHANGED));
	});

	it('normalizes keywords and mustHave with UX edit caps', () => {
		expect(normalizeKeywords(['  Java  ', 'java', 'JAVA', 'Spring'])).toEqual(['Java', 'Spring']);
		expect(normalizeKeywords(['x'.repeat(JOBSPEC_KEYWORD_CHARS + 8)])[0]?.length).toBe(
			JOBSPEC_KEYWORD_CHARS
		);
		expect(
			normalizeKeywords(Array.from({ length: JOBSPEC_KEYWORD_MAX + 5 }, (_, i) => `kw-${i}`))
		).toHaveLength(JOBSPEC_KEYWORD_MAX);
		expect(normalizeMustHave(['  Spring Boot  ', 'spring boot'])).toEqual(['Spring Boot']);
		expect(normalizeMustHave(['y'.repeat(JOBSPEC_MUST_HAVE_CHARS + 4)])[0]?.length).toBe(
			JOBSPEC_MUST_HAVE_CHARS
		);
		expect(normalizeExcerpt('e'.repeat(JOBSPEC_EXCERPT_CHARS + 50))).toHaveLength(
			JOBSPEC_EXCERPT_CHARS
		);
	});

	it('derives an unedited spec from the posting, not candidate facts', () => {
		const spec = deriveApplicationJobSpec(job(POSTING));
		expect(spec.edited).toBe(false);
		expect(spec.sourceHash).toBe(jobSourceHash(POSTING));
		expect(spec.keywords.some((item) => /java|spring/i.test(item))).toBe(true);
		expect(spec.mustHave.some((item) => /java|spring/i.test(item))).toBe(true);
		expect(spec.excerpt).not.toMatch(/Jane Doe|I led|my experience/i);
	});

	it('re-derives in silence when edited is false and the posting hash drifted', () => {
		const stored = deriveApplicationJobSpec(job(POSTING));
		const view = resolveApplicationJobSpec(job(CHANGED), stored);
		expect(view.silentRederive).toBe(true);
		expect(view.stale).toBe(false);
		expect(view.spec.edited).toBe(false);
		expect(view.spec.sourceHash).toBe(jobSourceHash(CHANGED));
	});

	it('refreshes a legacy unedited spec for the same posting but preserves explicit edits', () => {
		const target = job('Nice to have:\n- Terraform\nRequirements: Advanced English');
		const legacy = {
			keywords: ['terraform'],
			mustHave: ['Terraform'],
			excerpt: target.rawText,
			edited: false,
			sourceHash: jobSourceHash(target.rawText)
		};
		const view = resolveApplicationJobSpec(target, legacy);
		expect(view.silentRederive).toBe(true);
		expect(view.spec.mustHave).toEqual(['Advanced English']);
		expect(shouldPersistResolvedJobSpec(view, legacy)).toBe(true);
		expect(resolveApplicationJobSpec(target, view.spec).silentRederive).toBe(false);
		const edited = { ...legacy, edited: true };
		const editedView = resolveApplicationJobSpec(target, edited);
		expect(editedView.spec).toEqual(edited);
		expect(shouldPersistResolvedJobSpec(editedView, edited)).toBe(false);
	});

	it('keeps an edited spec and marks stale when the posting changed', () => {
		const stored = {
			...deriveApplicationJobSpec(job(POSTING)),
			keywords: ['java', 'hand-edited'],
			edited: true
		};
		const view = resolveApplicationJobSpec(job(CHANGED), stored);
		expect(view.silentRederive).toBe(false);
		expect(view.stale).toBe(true);
		expect(view.spec.keywords).toContain('hand-edited');
		expect(isJobSpecStale(view.spec, CHANGED)).toBe(true);
	});

	it('re-derives an unedited JobSpec stored under the legacy UTF-16 sourceHash', () => {
		const raw = 'Requisitos: experiência com Java e ação em produção.';
		const stored = {
			...deriveApplicationJobSpec(job(raw)),
			sourceHash: fnv1aHexUtf16(raw),
			edited: false
		};
		expect(stored.sourceHash).not.toBe(jobSourceHash(raw));
		const view = resolveApplicationJobSpec(job(raw), stored);
		expect(view.silentRederive).toBe(true);
		expect(view.stale).toBe(false);
		expect(view.spec.sourceHash).toBe(jobSourceHash(raw));
		expect(view.spec.edited).toBe(false);
		expect(shouldPersistResolvedJobSpec(view, stored)).toBe(true);
	});

	it('keeps edited JobSpec when only the hash encoding drifted', () => {
		const stored = {
			...deriveApplicationJobSpec(job(POSTING)),
			keywords: ['hand-edited'],
			edited: true,
			sourceHash: fnv1aHexUtf16(POSTING)
		};
		expect(stored.sourceHash).not.toBe(jobSourceHash(POSTING));
		const view = resolveApplicationJobSpec(job(POSTING), stored);
		expect(view.stale).toBe(false);
		expect(view.silentRederive).toBe(false);
		expect(view.spec.keywords).toContain('hand-edited');
		expect(view.spec.sourceHash).toBe(jobSourceHash(POSTING));
		expect(isJobSpecStale(view.spec, POSTING)).toBe(false);
		expect(shouldPersistResolvedJobSpec(view, stored)).toBe(true);
	});

	it('does not persist a stale edited spec whose posting actually changed', () => {
		const stored = {
			...deriveApplicationJobSpec(job(POSTING)),
			keywords: ['hand-edited'],
			edited: true
		};
		const view = resolveApplicationJobSpec(job(CHANGED), stored);
		expect(view.stale).toBe(true);
		expect(shouldPersistResolvedJobSpec(view, stored)).toBe(false);
	});

	it('uses a stored ApplicationJobSpec as tailor vocabulary when edited', () => {
		const target = job(POSTING);
		const stored = {
			keywords: ['uptime-slo'],
			mustHave: ['Own production APIs'],
			excerpt: 'Northwind Labs is hiring.',
			edited: true,
			sourceHash: jobSourceHash(POSTING)
		};
		const spec = resolvePromptJobSpec(target, stored);
		expect(spec.keywords).toEqual(['uptime-slo']);
		expect(spec.mustHave).toEqual(['Own production APIs']);
	});

	it('uses a bare prompt JobSpec as-is', () => {
		const spec = resolvePromptJobSpec(job(POSTING), {
			keywords: ['kafka'],
			mustHave: ['Kubernetes'],
			excerpt: 'Requirements: Kafka'
		});
		expect(spec.keywords).toEqual(['kafka']);
		expect(spec.mustHave).toEqual(['Kubernetes']);
	});
});
