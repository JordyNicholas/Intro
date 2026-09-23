import { browser } from '$app/environment';
import type { CvSectionId, CvTemplate } from '$lib/domain/template';
import {
	ALL_SECTIONS,
	CURATED_TEMPLATES,
	CUSTOM_TEMPLATE_STORAGE_KEY,
	PREFERRED_TEMPLATE_STORAGE_KEY,
	UPLOADED_TEMPLATE_STORAGE_KEY,
	getTemplate as getCuratedTemplate
} from '$lib/domain/template';
import { mirrorSync } from '$lib/db/mirror-client';

export { UPLOADED_TEMPLATE_STORAGE_KEY };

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

export function loadUploadedTemplate(): CvTemplate | null {
	if (!browser) return null;
	try {
		const raw = localStorage.getItem(UPLOADED_TEMPLATE_STORAGE_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as CvTemplate;
		if (parsed.id !== 'uploaded' || parsed.kind !== 'uploaded') return null;
		return parsed;
	} catch {
		return null;
	}
}

export function listTemplates(): CvTemplate[] {
	const custom = loadCustomBlank();
	const uploaded = loadUploadedTemplate();
	let list = CURATED_TEMPLATES.map((t) => (t.id === 'blank' && custom ? custom : t));
	if (uploaded) {
		list = [...list.filter((t) => t.id !== 'uploaded'), uploaded];
	}
	return list;
}

/** Resolve curated, blank custom, or uploaded templates (browser or server-passed). */
export function resolveTemplate(
	id: string | undefined | null,
	extras?: { blank?: CvTemplate | null; uploaded?: CvTemplate | null }
): CvTemplate {
	if (id === 'uploaded') {
		const uploaded = extras?.uploaded ?? (browser ? loadUploadedTemplate() : null);
		if (uploaded) return uploaded;
	}
	if (id === 'blank') {
		const blank = extras?.blank ?? (browser ? loadCustomBlank() : null);
		if (blank) return blank;
	}
	return getCuratedTemplate(id);
}

/** Alias — prefer resolveTemplate when custom/uploaded may apply. */
export function getTemplate(id: string | undefined | null): CvTemplate {
	return resolveTemplate(id);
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
		mirrorSync({ prefs: { customBlank: blank } });
	}
	return blank;
}

export function saveUploadedTemplate(template: CvTemplate): CvTemplate {
	const toSave: CvTemplate = {
		...template,
		id: 'uploaded',
		kind: 'uploaded'
	};
	if (browser) {
		localStorage.setItem(UPLOADED_TEMPLATE_STORAGE_KEY, JSON.stringify(toSave));
		mirrorSync({ prefs: { uploadedTemplate: toSave } });
	}
	return toSave;
}

export function clearUploadedTemplate(): void {
	if (!browser) return;
	localStorage.removeItem(UPLOADED_TEMPLATE_STORAGE_KEY);
	mirrorSync({ prefs: { uploadedTemplate: null } });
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
	mirrorSync({ prefs: { preferredCvTemplateId: id } });
}

export { CURATED_TEMPLATES, ALL_SECTIONS };
