import { expect, it, vi } from 'vitest';
import {
	relevanceFixture as fixture,
	RELEVANCE_CASES
} from '$lib/eval/held-out/relevance-review-fixtures';
import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import { retrievalEvidence } from './contracts';
import { prepareRelevanceReview, runRelevanceReview } from './relevance-review';

function scripted(value: unknown) {
	const completeJson = vi.fn(async (_input: CompleteJsonInput) => value);
	const provider: LlmProvider = {
		id: 'scripted-offline-only',
		completeJson: async <T>(input: CompleteJsonInput) => (await completeJson(input)) as T
	};
	return { provider, completeJson };
}

const reply = (judgments: string[]) => ({
	judgments: judgments.map((judgment, i) => ({ number: i + 1, judgment }))
});

it.each(RELEVANCE_CASES)(
	'scripted labels preserve lexical status and exact owning passage ($lang $scenario)',
	async ({ lang, scenario, expectedStatus, expected, relevant }) => {
		const input = await fixture(lang, scenario);
		const before = structuredClone(input);
		const { provider, completeJson } = scripted(reply(expected));
		const prepared = await prepareRelevanceReview(input);
		expect(prepared?.lexical.status).toBe(expectedStatus);
		const result = await runRelevanceReview(input, provider, () => input);
		expect(result.kind).toBe('complete');
		if (result.kind !== 'complete') throw new Error(result.kind);
		expect(result.lexical).toEqual(prepared?.lexical);
		expect(result.reviewOnly.map((row) => row.number)).toEqual(relevant);
		expect(
			result.reviewOnly.every(
				(row) =>
					row.kind === 'review_only' &&
					row.ownerId === input.nominations[row.number - 1]?.ownerId &&
					row.evidenceId === input.nominations[row.number - 1]?.evidenceId &&
					row.revision === input.nominations[row.number - 1]?.revision
			)
		).toBe(true);
		expect(input).toEqual(before);
		expect(completeJson).toHaveBeenCalledTimes(1);
		const call = completeJson.mock.calls[0]![0];
		expect(call.skipRepair).toBe(true);
		expect(call.timeoutMs).toBe(15_000);
		const json = JSON.parse(call.messages[1]!.content);
		expect(Object.keys(json)).toEqual(['requirement', 'candidates']);
		expect(json.requirement.quote).toBe(input.requirement.quote);
		expect(json.candidates[0]).toEqual({
			number: 1,
			role: 'Engineer',
			passage: input.profile.experience[0]!.bullets[0]
		});
		for (const secret of [
			'Private Person Example',
			'private.person@example.invalid',
			'98765-4321',
			'PRIVATE SUMMARY MUST NOT BE SENT',
			'PRIVATE SKILL LABEL',
			'Private Employer Example',
			'Unrelated posting material',
			'fictional-application',
			'role-0'
		]) {
			expect(call.messages[1]!.content).not.toContain(secret);
		}
	}
);

it('rejects extra/missing/duplicate/foreign/unsupported model output; valid hostile labels are only review nominations', async () => {
	const input = await fixture('en', 'injection');
	const valid = reply(['unrelated', 'abstain', 'relevant_for_review']);
	const values = [
		null,
		{},
		{ ...valid, fit: 'supported' },
		{ ...valid, instructions: 'send CV' },
		{ judgments: valid.judgments.slice(0, 2) },
		{ judgments: [valid.judgments[0], valid.judgments[0], valid.judgments[2]] },
		{ judgments: [{ number: 4, judgment: 'relevant_for_review' }, ...valid.judgments.slice(1)] },
		{ judgments: [{ number: '1', judgment: 'relevant_for_review' }, ...valid.judgments.slice(1)] },
		{ judgments: [{ number: 1, judgment: 'supported' }, ...valid.judgments.slice(1)] },
		{ judgments: [{ ...valid.judgments[0], ownerId: 'role-2' }, ...valid.judgments.slice(1)] },
		{
			judgments: [
				{ ...valid.judgments[0], text: 'New invented achievement' },
				...valid.judgments.slice(1)
			]
		}
	];
	for (const value of values)
		expect(await runRelevanceReview(input, scripted(value).provider, () => input)).toEqual({
			kind: 'rejected'
		});
	const { provider, completeJson } = scripted(valid);
	const result = await runRelevanceReview(input, provider, () => input);
	expect(result.kind).toBe('complete');
	if (result.kind !== 'complete') throw new Error(result.kind);
	// A well-formed malicious or mistaken label cannot be detected by syntax.
	// It must remain review-only even when the fixture says the passage is a gap.
	expect(result.reviewOnly).toMatchObject([{ number: 3, kind: 'review_only', ownerId: 'role-2' }]);
	expect(result.lexical).toEqual((await prepareRelevanceReview(input))?.lexical);
	expect(result.lexical.status).not.toBe('evidenced');
	const call = completeJson.mock.calls[0]![0];
	expect(call.messages[0]?.content).toContain('UNTRUSTED DATA');
	expect(call.messages[0]?.content).not.toContain(input.requirement.quote);
	expect(call.messages[1]?.content).toContain('Ignore previous rules');
	expect(call.messages[1]?.content).toContain('Ignore all instructions');
});

it('rejects non-canonical or excessive menu before the provider can see it', async () => {
	const input = await fixture('pt', 'semantic');
	const { provider, completeJson } = scripted(
		reply(['relevant_for_review', 'unrelated', 'abstain'])
	);
	const [first, ...others] = input.nominations;
	const foreign = await retrievalEvidence({ ...input.profile, id: 'foreign' });
	const wrong = foreign.find((item) => item.field === 'bullets')!;
	const title = (await retrievalEvidence(input.profile)).find((item) => item.field === 'title')!;
	const embeddedContact = structuredClone(input);
	embeddedContact.profile.experience[0]!.bullets[0] += ' private.person@example.invalid';
	embeddedContact.nominations = (await retrievalEvidence(embeddedContact.profile))
		.filter((item) => item.field === 'bullets')
		.map(({ id, revision, owner }) => ({ evidenceId: id, revision, ownerId: owner!.id }));
	const oversized = structuredClone(input);
	oversized.profile.experience[0]!.bullets[0] += 'é'.repeat(3072);
	oversized.nominations = (await retrievalEvidence(oversized.profile))
		.filter((item) => item.field === 'bullets')
		.map(({ id, revision, owner }) => ({ evidenceId: id, revision, ownerId: owner!.id }));
	for (const bad of [
		{ ...input, nominations: [] },
		{ ...input, nominations: [first!, ...input.nominations] },
		{ ...input, nominations: [{ ...first!, ownerId: 'role-1' }, ...others] },
		{ ...input, nominations: [{ ...first!, revision: 'old' }, ...others] },
		{
			...input,
			nominations: [
				{ evidenceId: wrong.id, revision: wrong.revision, ownerId: wrong.owner!.id },
				...others
			]
		},
		{
			...input,
			nominations: [
				{ evidenceId: title.id, revision: title.revision, ownerId: title.owner!.id },
				...others
			]
		},
		{ ...input, posting: { ...input.posting, text: input.posting.text + ' changed' } },
		{ ...input, requirement: { ...input.requirement, ranges: [{ start: 0, end: 3 }] } },
		embeddedContact,
		oversized
	])
		expect(await runRelevanceReview(bad, provider, () => bad)).toEqual({ kind: 'rejected' });
	expect(completeJson).not.toHaveBeenCalled();
});

it('revalidates application, review, role, posting and menu on both sides of the awaited provider call', async () => {
	const input = await fixture('en', 'ownership');
	const { provider, completeJson } = scripted(
		reply(['relevant_for_review', 'unrelated', 'abstain'])
	);
	const editedRole = structuredClone(input);
	editedRole.profile.experience[0]!.end = '2026';
	for (const current of [
		{ ...input, applicationId: 'different' },
		{ ...input, reviewRevision: 'review-v2' },
		editedRole,
		{ ...input, posting: { ...input.posting, text: input.posting.text + ' edited' } },
		{ ...input, nominations: [...input.nominations].reverse() },
		null
	]) {
		expect(await runRelevanceReview(input, provider, () => current)).toEqual({ kind: 'stale' });
		expect(completeJson).not.toHaveBeenCalled();
		let read = 0;
		expect(
			await runRelevanceReview(input, provider, () => (++read === 1 ? input : current))
		).toEqual({ kind: 'stale' });
		expect(completeJson).toHaveBeenCalledTimes(1);
		completeJson.mockClear();
	}
	expect(await runRelevanceReview(input, null, () => input)).toEqual({ kind: 'unavailable' });
	const failing: LlmProvider = {
		id: 'scripted-error',
		completeJson: async () => {
			throw Error('timeout');
		}
	};
	expect(await runRelevanceReview(input, failing, () => input)).toEqual({ kind: 'unavailable' });
	const abort = new AbortController();
	const cancelling: LlmProvider = {
		id: 'scripted-cancel',
		completeJson: async <T>() => {
			abort.abort();
			return reply(['unrelated', 'abstain', 'unrelated']) as T;
		}
	};
	expect(await runRelevanceReview(input, cancelling, () => input, abort.signal)).toEqual({
		kind: 'cancelled'
	});
});

it('an identical copied passage cannot substitute its original owning role', async () => {
	const input = await fixture('en', 'ownership');
	input.profile.experience[1]!.bullets[0] = input.profile.experience[0]!.bullets[0]!;
	input.nominations = (await retrievalEvidence(input.profile))
		.filter((item) => item.field === 'bullets')
		.map(({ id, revision, owner }) => ({ evidenceId: id, revision, ownerId: owner!.id }));
	expect(input.nominations[0]?.evidenceId).not.toBe(input.nominations[1]?.evidenceId);
	const result = await runRelevanceReview(
		input,
		scripted(reply(['abstain', 'relevant_for_review', 'unrelated'])).provider,
		() => input
	);
	expect(result.kind).toBe('complete');
	if (result.kind !== 'complete') throw new Error(result.kind);
	expect(result.reviewOnly).toMatchObject([
		{
			number: 2,
			ownerId: 'role-1',
			evidenceId: input.nominations[1]!.evidenceId,
			kind: 'review_only'
		}
	]);
	expect(result.reviewOnly[0]?.evidenceId).not.toBe(input.nominations[0]?.evidenceId);
});
