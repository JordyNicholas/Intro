import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import { repairBudget } from './repair-budget';

export type SchemaParseResult<T> = { ok: true; value: T } | { ok: false; message: string };

export type SchemaRepairResult<T> = {
	value: T;
	repaired: boolean;
};

function errorCode(error: unknown): string | undefined {
	if (error == null || typeof error !== 'object') return undefined;
	const code = (error as { code?: unknown }).code;
	return typeof code === 'string' ? code : undefined;
}

export function isSchemaFailure(error: unknown): boolean {
	const code = errorCode(error);
	return code === 'schema_invalid' || code === 'invalid_json';
}

function rawTextFrom(error: unknown, fallback?: unknown): string | undefined {
	if (error && typeof error === 'object' && 'rawText' in error) {
		const raw = (error as { rawText?: unknown }).rawText;
		if (typeof raw === 'string' && raw.trim()) return raw;
	}
	if (fallback === undefined) return undefined;
	try {
		return JSON.stringify(fallback);
	} catch {
		return undefined;
	}
}

function schemaInvalidError(message: string, rawText?: string): Error & { code: 'schema_invalid' } {
	return Object.assign(new Error(message), {
		code: 'schema_invalid' as const,
		rawText
	});
}

/**
 * Post-hoc parse + exactly one repair when JSON is unparseable or fails the step schema.
 * Callers pass `skipRepair` so `withJsonRepair` does not consume that single attempt.
 */
export async function completeWithSchemaRepair<T>(
	provider: LlmProvider,
	input: CompleteJsonInput,
	parse: (raw: unknown) => SchemaParseResult<T>
): Promise<SchemaRepairResult<T>> {
	const budget = repairBudget(input, provider);
	const attempt = async (req: CompleteJsonInput): Promise<T> => {
		let raw: unknown;
		try {
			raw = await provider.completeJson<unknown>(budget.request({ ...req, skipRepair: true }));
		} catch (error) {
			budget.check();
			if (isSchemaFailure(error)) {
				throw schemaInvalidError(
					error instanceof Error ? error.message : 'Model response was not valid JSON.',
					rawTextFrom(error)
				);
			}
			throw error;
		}
		budget.check();
		const parsed = parse(raw);
		if (!parsed.ok) {
			throw schemaInvalidError(parsed.message, rawTextFrom(undefined, raw));
		}
		budget.check();
		return parsed.value;
	};

	try {
		return { value: await attempt(input), repaired: false };
	} catch (error) {
		if (!isSchemaFailure(error)) throw error;
		budget.check();
		const raw = rawTextFrom(error);
		const repairUser = [
			'Your previous response did not match the required JSON schema.',
			raw ? `Previous response (fix):\n${raw.slice(0, 2_000)}` : null,
			'Return JSON only that matches the schema. No markdown fences, no commentary.'
		]
			.filter(Boolean)
			.join('\n\n');
		try {
			return {
				value: await attempt({
					...input,
					messages: [...input.messages, { role: 'user', content: repairUser }]
				}),
				repaired: true
			};
		} catch (retryError) {
			if (!isSchemaFailure(retryError)) throw retryError;
			throw schemaInvalidError(
				retryError instanceof Error
					? retryError.message
					: 'Model response failed schema validation after repair.',
				rawTextFrom(retryError)
			);
		}
	}
}
