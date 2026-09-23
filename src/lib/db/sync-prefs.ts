import type { CvTemplate } from '$lib/domain/template';

/** Browser prefs mirrored to durable sync (no secrets). */
export type SyncPrefs = {
	preferredCvTemplateId?: string | null;
	preferredLetterTemplateId?: string | null;
	customBlank?: CvTemplate | null;
	uploadedTemplate?: CvTemplate | null;
};
