import { browser } from '$app/environment';
import type { CvSectionId, CvTemplate } from '$lib/domain/template';
import {
	ALL_SECTIONS,
	CURATED_TEMPLATES,
	CUSTOM_TEMPLATE_STORAGE_KEY,
	PREFERRED_TEMPLATE_STORAGE_KEY,
	getTemplate
} from '$lib/domain/template';

export function listTemplates(): CvTemplate[] {
	const custom = loadCustomBlank();
	if (!custom) return CURATED_TEMPLATES;
	return CURATED_TEMPLATES.map((t) => (t.id === 'blank' ? custom : t));
}

export function loadCustomBlank(): CvTemplate | null {
	if (!browser) return null;
	try {
		const raw = localStorage.getItem(CUSTOM_TEMPLATE_STORAGE_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as CvTemplate;
		if (parsed.id !== 'blank') return null;
		return parsed;
	} catch {
		return null;
	}
}

export function saveCustomBlank(sections: CvSectionId[]): CvTemplate {
	const blank: CvTemplate = {
		id: 'blank',
		name: 'Blank',
		kind: 'blank',
		description: 'Your custom section order.',
		sections: sections.length ? sections : ALL_SECTIONS,
		density: 'balanced',
		headingStyle: 'plain',
		layout: 'us-classic',
		defaultLang: 'en',
		guidance: [
			'Respect the user’s section order exactly.',
			'Keep formal professional wording; tighten for the job without inventing facts.'
		]
	};
	if (browser) {
		localStorage.setItem(CUSTOM_TEMPLATE_STORAGE_KEY, JSON.stringify(blank));
	}
	return blank;
}

export function loadPreferredTemplateId(): string {
	if (!browser) return 'harvard-college';
	try {
		return localStorage.getItem(PREFERRED_TEMPLATE_STORAGE_KEY) ?? 'harvard-college';
	} catch {
		return 'harvard-college';
	}
}

export function savePreferredTemplateId(id: string): void {
	if (!browser) return;
	localStorage.setItem(PREFERRED_TEMPLATE_STORAGE_KEY, id);
}

export { getTemplate, CURATED_TEMPLATES, ALL_SECTIONS };
