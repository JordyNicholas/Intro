import { expect, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { downloadCvDocx, downloadCvPdf } from '$lib/cv/export';
import { tailorCv } from '$lib/cv/tailor';
import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import { getLetterTemplate } from '$lib/domain/letter-template';
import { getTemplate } from '$lib/domain/template';
import { captureCvDraftLayout, captureLetterDraftLayout } from '$lib/export/draft-layout';
import { saveBlob } from '$lib/export/save-blob';
import { downloadLetterDocx, downloadLetterPdf } from '$lib/letter/export';
import { tailorLetter } from '$lib/letter/tailor';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { cassetteKeyFromMessages } from '../cassette-provider';
import type { DocumentKind, ReleaseCase } from './fixtures';

export const replayModel = 'held-out-handwritten';

export function replayProvider(
	fixture: ReleaseCase,
	onCall?: (input: CompleteJsonInput) => void
): LlmProvider {
	return {
		id: replayModel,
		async completeJson<T>(input: CompleteJsonInput): Promise<T> {
			onCall?.(input);
			const { step } = cassetteKeyFromMessages(input.messages);
			if (step === 'tailor_cv') return fixture.documents.cv.reply as T;
			if (step === 'tailor_letter') return fixture.documents.letter.reply as T;
			throw new Error(`Unexpected replay step ${step ?? 'unknown'}`);
		}
	};
}

export async function generateArtifacts(
	fixture: ReleaseCase,
	document: DocumentKind,
	provider: LlmProvider | null
) {
	const templateId = fixture.documents[document].templateId;
	const common = {
		profile: fixture.profile,
		job: fixture.job,
		jobSpec: fixture.jobSpec,
		lang: fixture.lang,
		approvedFacts: []
	};
	const downloads = vi.mocked(saveBlob);
	downloads.mockClear();
	const timing = { generate: 0, pdf: 0, docx: 0 };
	async function measure<T>(stage: keyof typeof timing, run: () => Promise<T>): Promise<T> {
		const start = performance.now();
		const value = await run();
		timing[stage] = performance.now() - start;
		return value;
	}
	let result;
	if (document === 'cv') {
		const template = getTemplate(templateId);
		result = await measure('generate', () => tailorCv({ ...common, template }, provider));
		const html = result.html;
		const layout = captureCvDraftLayout(html, template);
		await measure('pdf', () => downloadCvPdf({ html, layout, filename: 'cv.pdf' }));
		await measure('docx', () => downloadCvDocx({ html, layout, filename: 'cv.docx' }));
	} else {
		const template = getLetterTemplate(templateId);
		result = await measure('generate', () => tailorLetter({ ...common, template }, provider));
		const html = result.html;
		const layout = captureLetterDraftLayout(html, template);
		await measure('pdf', () => downloadLetterPdf({ html, layout, filename: 'letter.pdf' }));
		await measure('docx', () => downloadLetterDocx({ html, layout, filename: 'letter.docx' }));
	}
	expect(downloads.mock.calls.map(([, filename]) => filename)).toEqual([
		`${document}.pdf`,
		`${document}.docx`
	]);
	const artifacts = [];
	for (const [blob, filename] of downloads.mock.calls) {
		const bytes = new Uint8Array(await blob.arrayBuffer());
		const pages = filename.endsWith('.pdf')
			? (await PDFDocument.load(bytes)).getPageCount()
			: undefined;
		const { text, kind } = await extractTextFromFile(bytes, filename);
		artifacts.push({ kind, pages, text });
	}
	return { result, artifacts, timing };
}
