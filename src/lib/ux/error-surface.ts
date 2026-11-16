import type { ConnectionTestSummary } from '$lib/domain/ai-connection';
import type { ApplicationLang } from '$lib/domain/application';
import { studioCopy } from './studio-copy';

export const ERROR_SURFACE_CODES = [
	'unauthorized',
	'model_not_found',
	'unreachable',
	'external_blocked',
	'timeout',
	'invalid_json',
	'schema_invalid',
	'rate_limited',
	'unsupported',
	'workspace_trust',
	'unknown'
] as const;

export type ErrorSurfaceCode = (typeof ERROR_SURFACE_CODES)[number];

export type ConnectionFailure = {
	code: string;
	message: string;
	summary?: ConnectionTestSummary;
	detail?: string;
};

export type ConnectionErrorSurface = {
	code: ErrorSurfaceCode;
	title: string;
	summary: string;
	steps: string[];
	details: string;
};

const KNOWN = new Set<string>(ERROR_SURFACE_CODES);

const PING_DETAIL_CODES = new Set<ErrorSurfaceCode>(['schema_invalid', 'invalid_json']);

export function resolveErrorSurfaceCode(code?: string, message?: string): ErrorSurfaceCode {
	const normalized = (code ?? '').trim().toLowerCase().replace(/-/g, '_');
	if (normalized === 'cli_workspace_trust') return 'workspace_trust';
	if (
		message &&
		(/workspace trust/i.test(message) ||
			/do you trust the contents of this directory/i.test(message))
	) {
		return 'workspace_trust';
	}
	if (normalized && KNOWN.has(normalized) && normalized !== 'unknown') {
		return normalized as ErrorSurfaceCode;
	}
	return 'unknown';
}

function appendLabeledBlock(parts: string[], label: string, value: string) {
	parts.push(value.includes('\n') ? `${label}\n${value}` : `${label} ${value}`);
}

export function formatErrorDetails(
	failure: ConnectionFailure,
	lang: ApplicationLang = 'en'
): string {
	const copy = studioCopy(lang);
	const resolved = resolveErrorSurfaceCode(failure.code, failure.message);
	const parts: string[] = [];
	const detail = failure.detail?.trim() ?? '';

	if (PING_DETAIL_CODES.has(resolved)) {
		parts.push(`${copy.errorSurface.expectedLabel} ${copy.errorSurface.expectedPing}`);
		if (detail) appendLabeledBlock(parts, copy.errorSurface.receivedLabel, detail);
		if (failure.code.trim()) parts.push(`Code: ${failure.code.trim()}`);
		return parts.join('\n\n');
	}

	if (failure.code.trim()) parts.push(`Code: ${failure.code.trim()}`);
	if (!failure.summary && failure.message.trim()) parts.push(failure.message.trim());
	if (detail) parts.push(detail);
	return parts.join('\n\n');
}

export function connectionErrorSurface(
	failure: ConnectionFailure,
	lang: ApplicationLang
): ConnectionErrorSurface {
	const copy = studioCopy(lang);
	const code = resolveErrorSurfaceCode(failure.code, failure.message);
	const fromSummary = failure.summary?.[lang]?.trim();
	const steps = copy.errorSurface.steps[code].slice(0, 3);
	const summary = PING_DETAIL_CODES.has(code)
		? copy.errorSurface.summaries[code]
		: fromSummary || copy.errorSurface.summaries[code];
	return {
		code,
		title: copy.setup.couldNotConnect,
		summary,
		steps,
		details: formatErrorDetails(failure, lang)
	};
}
