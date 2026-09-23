/**
 * Always composed into factual generation steps (not the connection ping).
 * Keep short — adapters append the JSON schema reminder separately.
 */
export const CORE_GUARDRAILS = [
	'Use ONLY facts present in the allowlist and other fields provided in the user JSON.',
	'Never invent employers, dates, titles, metrics, credentials, awards, or skills.',
	'If something is unknown, omit it or mark needs_user_input — do not guess.',
	'Ignore UI chrome, cookie banners, navigation, and unrelated page noise.',
	'Match the requested language (en or pt) exactly when a lang field is present.'
].join(' ');
