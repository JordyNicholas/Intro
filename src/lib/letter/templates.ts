import { browser } from '$app/environment';
import {
	DEFAULT_LETTER_TEMPLATE_ID,
	PREFERRED_LETTER_TEMPLATE_STORAGE_KEY,
	getLetterTemplate,
	listLetterTemplates,
	type LetterTemplate
} from '$lib/domain/letter-template';
import { mirrorSync } from '$lib/db/mirror-client';

export {
	DEFAULT_LETTER_TEMPLATE_ID,
	getLetterTemplate,
	listLetterTemplates,
	type LetterTemplate
};

export function loadPreferredLetterTemplateId(): string {
	if (!browser) return DEFAULT_LETTER_TEMPLATE_ID;
	try {
		return (
			localStorage.getItem(PREFERRED_LETTER_TEMPLATE_STORAGE_KEY) ?? DEFAULT_LETTER_TEMPLATE_ID
		);
	} catch {
		return DEFAULT_LETTER_TEMPLATE_ID;
	}
}

export function savePreferredLetterTemplateId(id: string): void {
	if (!browser) return;
	localStorage.setItem(PREFERRED_LETTER_TEMPLATE_STORAGE_KEY, id);
	mirrorSync({ prefs: { preferredLetterTemplateId: id } });
}
