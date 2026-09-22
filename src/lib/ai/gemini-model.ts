/** Normalize a Gemini model id for the generateContent path segment. */
export function normalizeGeminiModelId(model: string): string {
	const trimmed = model.trim();
	if (!trimmed) return trimmed;
	// Users sometimes paste the full resource name from ListModels.
	return trimmed.replace(/^models\//i, '');
}

/**
 * Free-tier-friendly defaults shown in the AI setup wizard.
 * `gemini-flash-latest` matches Google AI Studio’s sample curl and tracks the
 * current Flash alias so fixed ids do not go stale overnight.
 */
export const GEMINI_SUGGESTED_MODELS = [
	{
		id: 'gemini-flash-latest',
		label: 'Flash (latest)',
		note: 'Same alias as Google AI Studio’s sample curl'
	},
	{
		id: 'gemini-3.5-flash-lite',
		label: '3.5 Flash-Lite',
		note: 'Pin a stable id; higher free-tier headroom'
	},
	{
		id: 'gemini-3.5-flash',
		label: '3.5 Flash',
		note: 'Balanced quality; free tier available'
	},
	{
		id: 'gemini-3.8-flash',
		label: '3.8 Flash',
		note: 'Newest Flash; check free-tier limits in AI Studio'
	}
] as const;

export const GEMINI_RETIRED_MODELS = new Set([
	'gemini-2.0-flash',
	'gemini-2.0-flash-001',
	'gemini-2.0-flash-exp',
	'gemini-2.0-flash-lite',
	'gemini-2.0-flash-lite-001'
]);

export function geminiModelNotFoundMessage(model: string): string {
	const id = normalizeGeminiModelId(model);
	if (GEMINI_RETIRED_MODELS.has(id)) {
		return `Model not found: ${id} was shut down. Use ${GEMINI_SUGGESTED_MODELS[0].id} (or another current Flash id from Google AI Studio).`;
	}
	return `Model not found: ${id}. Use a current id such as ${GEMINI_SUGGESTED_MODELS.map((m) => m.id).join(', ')}.`;
}
