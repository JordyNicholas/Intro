import { NO_OUTPUT_SELECTED, type ApplicationLang } from '$lib/domain/application';
import { studioCopy } from './studio-copy';

function errorCodeOf(err: unknown): string | undefined {
	if (typeof err !== 'object' || err === null || !('code' in err)) return undefined;
	const code = (err as { code: unknown }).code;
	return typeof code === 'string' && code.trim() ? code : undefined;
}

/**
 * Copy for `createApplication` failures on the wizard page.
 * Known codes map to i18n; anything else uses a generic fallback — never `err.message`.
 */
export function wizardCreateErrorMessage(err: unknown, lang: ApplicationLang): string {
	const t = studioCopy(lang).wizard;
	if (errorCodeOf(err) === NO_OUTPUT_SELECTED) return t.outputsNeedOne;
	return t.createFailed;
}

function isFailedPayload(data: unknown): boolean {
	return typeof data === 'object' && data !== null && 'ok' in data && data.ok === false;
}

/**
 * Ingest / research failures on the wizard page.
 * Known failed payloads map to i18n; anything else uses a generic fallback —
 * never `data.message` or other raw server text.
 */
export function wizardIngestErrorMessage(data: unknown, lang: ApplicationLang): string {
	const t = studioCopy(lang).wizard;
	return isFailedPayload(data) ? t.jobIngestFailed : t.requestFailed;
}

export function wizardResearchErrorMessage(data: unknown, lang: ApplicationLang): string {
	const t = studioCopy(lang).wizard;
	return isFailedPayload(data) ? t.companyResearchFailed : t.requestFailed;
}
