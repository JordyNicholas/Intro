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

/** Cursor CLI workspace-trust codes from Eng (`cli-error.ts`) plus aliases. */
const WORKSPACE_TRUST_CODES = new Set([
	'cli_workspace_trust',
	'workspace_trust',
	'workspace_trust_required',
	'workspace_trust_denied'
]);

export function resolveErrorSurfaceCode(code?: string, message?: string): ErrorSurfaceCode {
	const normalized = (code ?? '').trim().toLowerCase().replace(/-/g, '_');
	if (WORKSPACE_TRUST_CODES.has(normalized)) return 'workspace_trust';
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

export function formatErrorDetails(
	failure: ConnectionFailure,
	lang: ApplicationLang = 'en'
): string {
	const copy = studioCopy(lang);
	const resolved = resolveErrorSurfaceCode(failure.code, failure.message);
	const parts: string[] = [];

	if (resolved === 'schema_invalid') {
		const received = failure.detail?.trim() || failure.message.trim();
		parts.push(`${copy.errorSurface.expectedLabel} ${copy.errorSurface.expectedPing}`);
		if (received) {
			parts.push(
				received.includes('\n')
					? `${copy.errorSurface.receivedLabel}\n${received}`
					: `${copy.errorSurface.receivedLabel} ${received}`
			);
		}
		if (failure.code.trim()) parts.push(`Code: ${failure.code.trim()}`);
		if (failure.detail?.trim() && failure.message.trim() && failure.message.trim() !== received) {
			parts.push(failure.message.trim());
		}
		return parts.join('\n\n');
	}

	if (failure.code.trim()) parts.push(`Code: ${failure.code.trim()}`);
	if (failure.message.trim()) parts.push(failure.message.trim());
	if (failure.detail?.trim()) parts.push(failure.detail.trim());
	return parts.join('\n\n');
}

export function connectionErrorSurface(
	failure: ConnectionFailure,
	lang: ApplicationLang
): ConnectionErrorSurface {
	const copy = studioCopy(lang);
	const code = resolveErrorSurfaceCode(failure.code, failure.message);
	const steps = copy.errorSurface.steps[code].slice(0, 3);
	return {
		code,
		title: copy.setup.couldNotConnect,
		summary: copy.errorSurface.summaries[code],
		steps,
		details: formatErrorDetails(failure, lang)
	};
}
