import type { CompleteJsonInput, LlmMessage, LlmProvider } from '$lib/domain/ai-connection';
import { hashPrompt } from '$lib/ai/prompts/hash';
import type { PromptStep } from '$lib/ai/prompts';
import type { Cassette, CassetteError } from './types';

const STEP_MARKERS: { step: PromptStep; needle: string }[] = [
	{ step: 'tailor_cv', needle: 'STEP: Tailor a CV' },
	{ step: 'tailor_letter', needle: 'STEP: Tailor a cover letter' },
	{ step: 'brief_company', needle: 'STEP: Build a company briefing' },
	{ step: 'review_relevance', needle: 'STEP: Review the relevance of nominated evidence' },
	{ step: 'extract_job', needle: 'STEP: Extract structured job fields' },
	{ step: 'extract_job_spec', needle: 'STEP: Extract an editable JobSpec' },
	{ step: 'extract_company', needle: 'STEP: Extract proposed CompanyFact' },
	{ step: 'revise_in_place', needle: 'STEP: Rewrite ONLY the selectedText' },
	{ step: 'normalize_profile', needle: 'Normalize a partial Profile' },
	{ step: 'connection_test', needle: 'connection probe' }
];

export function inferPromptStep(system: string): PromptStep | null {
	return STEP_MARKERS.find((row) => system.includes(row.needle))?.step ?? null;
}

/** Hash the original system + first user message (repair follow-ups keep this key). */
export function cassetteKeyFromMessages(messages: LlmMessage[]): {
	step: PromptStep | null;
	promptHash: string;
} {
	const system = messages.find((m) => m.role === 'system')?.content ?? '';
	const user = messages.find((m) => m.role === 'user')?.content ?? '';
	return { step: inferPromptStep(system), promptHash: hashPrompt(system, user) };
}

function cassetteLookupKey(step: PromptStep | null, promptHash: string): string {
	return `${step ?? 'unknown'}:${promptHash}`;
}

function throwCassetteError(error: CassetteError): never {
	const err = Object.assign(new Error(error.message), {
		code: error.code,
		name: error.name ?? 'Error',
		status: error.status,
		rawText: error.rawText
	});
	throw err;
}

/**
 * Replay-only `LlmProvider`. Looks up a cassette by step + promptHash.
 * Never opens a network connection.
 */
export function createCassetteProvider(
	cassettes: Cassette[],
	options?: { id?: string }
): LlmProvider {
	const byKey = new Map<string, Cassette>();
	for (const cassette of cassettes) {
		byKey.set(cassetteLookupKey(cassette.step, cassette.promptHash), cassette);
	}
	const turnAt = new Map<string, number>();

	return {
		id: options?.id ?? 'cassette',
		async completeJson<T>(_input: CompleteJsonInput): Promise<T> {
			const { step, promptHash } = cassetteKeyFromMessages(_input.messages);
			const key = cassetteLookupKey(step, promptHash);
			const cassette = byKey.get(key);
			if (!cassette) {
				throw Object.assign(new Error(`No cassette for ${key}`), {
					code: 'unknown',
					promptHash,
					step
				});
			}
			const index = turnAt.get(key) ?? 0;
			const turn = cassette.turns[index];
			turnAt.set(key, index + 1);
			if (!turn) {
				throw Object.assign(new Error(`No cassette turn ${index} for ${key}`), {
					code: 'unknown'
				});
			}
			if (turn.kind === 'error') throwCassetteError(turn.error);
			return turn.body as T;
		}
	};
}

export function cassetteWithTurns(base: Cassette, id: string, turns: Cassette['turns']): Cassette {
	return { id, step: base.step, promptHash: base.promptHash, turns };
}
