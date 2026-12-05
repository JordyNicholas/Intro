import type { Profile } from '$lib/domain/profile';
import { looksLikeLinkedInPdf, parseLinkedInPdf } from './linkedin-pdf';
import { structureProfileFromText } from './structure';

export type UploadSource = 'cv' | 'linkedin';
export type UploadParser = 'linkedin-pdf' | 'cv';

/**
 * CV files stay on the general structurer. A LinkedIn PDF export is detected
 * and parsed on its own, then labeled as that source.
 */
export function structureUploadedProfile(
	text: string,
	options: { filename: string; kind: 'pdf' | 'docx'; source: UploadSource }
): { profile: Profile; parser: UploadParser } {
	if (options.kind === 'pdf') {
		const linkedIn = parseLinkedInPdf(text, options.filename);
		if (linkedIn && looksLikeLinkedInPdf(text)) {
			return { profile: linkedIn, parser: 'linkedin-pdf' };
		}
	}

	const label = options.source === 'linkedin' ? `LinkedIn · ${options.filename}` : options.filename;
	return {
		profile: structureProfileFromText(text, {
			source: { kind: options.kind, label },
			trackCvSectionOrder: options.source === 'cv'
		}),
		parser: 'cv'
	};
}
