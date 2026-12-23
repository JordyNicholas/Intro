import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';

/**
 * A repair is part of the original operation, not a new time allocation.
 * Pass the remaining monotonic budget to each adapter; a late response is
 * never accepted and an exhausted/cancelled operation never starts a retry.
 */
export function repairBudget(input: CompleteJsonInput, provider: LlmProvider) {
	const total = input.timeoutMs ?? provider.defaultTimeoutMs;
	const deadline = total === undefined ? undefined : performance.now() + total;
	function remaining(): number | undefined {
		if (input.signal?.aborted) {
			throw Object.assign(new Error('The operation was aborted.'), {
				name: 'AbortError',
				code: 'aborted'
			});
		}
		if (deadline === undefined) return undefined;
		const ms = Math.ceil(deadline - performance.now());
		if (ms <= 0) {
			throw Object.assign(new Error('The original provider deadline elapsed.'), {
				code: 'timeout'
			});
		}
		return ms;
	}
	return {
		check: remaining,
		request(request: CompleteJsonInput): CompleteJsonInput {
			const timeoutMs = remaining();
			return timeoutMs === undefined ? request : { ...request, timeoutMs };
		}
	};
}
