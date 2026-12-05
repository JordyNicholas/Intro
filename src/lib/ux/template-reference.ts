const stanfordPdf =
	'https://careered.stanford.edu/sites/g/files/sbiybj22801/files/media/file/resume-and-cover-letter-examples.pdf';
const europassPdf =
	'https://www.eea.europa.eu/about-us/jobs/application-documents/instructions_for_europass_cv.pdf';

/** Publisher-hosted PDFs only, never the third-party copies held for local study. */
export function templateReferencePdf(kind: 'cv' | 'letter', id: string): string | undefined {
	if (id === 'stanford-career') return stanfordPdf;
	if (kind === 'cv' && id === 'europass') return europassPdf;
	return undefined;
}
