import { describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { downloadCvDocx, downloadCvPdf } from '$lib/cv/export';
import { tailorCv } from '$lib/cv/tailor';
import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import { getLetterTemplate } from '$lib/domain/letter-template';
import { getTemplate } from '$lib/domain/template';
import { captureCvDraftLayout, captureLetterDraftLayout } from '$lib/export/draft-layout';
import { saveBlob } from '$lib/export/save-blob';
import { coverRequirement } from '$lib/job/requirement-coverage';
import { candidateHistory } from '$lib/cv/tailor-schema';
import { downloadLetterDocx, downloadLetterPdf } from '$lib/letter/export';
import { tailorLetter } from '$lib/letter/tailor';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { detectLang } from '$lib/text/language';
import { cassetteKeyFromMessages } from '../cassette-provider';
import { FIXTURE_VERSION, releaseCases, type DocumentKind, type ReleaseCase } from './fixtures';

vi.mock('$lib/export/save-blob', () => ({ saveBlob: vi.fn() }));

const documents = ['cv', 'letter'] as const;
const modes = ['manual', 'replay'] as const;
const replayModel = 'held-out-handwritten';

function replayProvider(fixture: ReleaseCase): LlmProvider {
	return {
		id: replayModel,
		async completeJson<T>({ messages }: CompleteJsonInput): Promise<T> {
			const { step } = cassetteKeyFromMessages(messages);
			if (step === 'tailor_cv') return fixture.documents.cv.reply as T;
			if (step === 'tailor_letter') return fixture.documents.letter.reply as T;
			throw new Error(`Unexpected replay step ${step ?? 'unknown'}`);
		}
	};
}

async function generateArtifacts(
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
	let result;
	if (document === 'cv') {
		const template = getTemplate(templateId);
		result = await tailorCv({ ...common, template }, provider);
		const html = result.html;
		const layout = captureCvDraftLayout(html, template);
		await downloadCvPdf({ html, layout, filename: 'cv.pdf' });
		await downloadCvDocx({ html, layout, filename: 'cv.docx' });
	} else {
		const template = getLetterTemplate(templateId);
		result = await tailorLetter({ ...common, template }, provider);
		const html = result.html;
		const layout = captureLetterDraftLayout(html, template);
		await downloadLetterPdf({ html, layout, filename: 'letter.pdf' });
		await downloadLetterDocx({ html, layout, filename: 'letter.docx' });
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
	return { result, artifacts };
}

function scoreText(fixture: ReleaseCase, document: DocumentKind, extractedText: string) {
	const text = extractedText.normalize('NFC').replace(/\s+/g, ' ').trim();
	const { evidence, forbidden } = fixture.documents[document];
	return {
		language: detectLang(text),
		retained: evidence.filter((check) => check.pattern.test(text)).map((check) => check.id),
		omitted: evidence.filter((check) => !check.pattern.test(text)).map((check) => check.id),
		unsupported: forbidden.filter((check) => check.pattern.test(text)).map((check) => check.id),
		requirements: fixture.requirements.map(({ id, priority, inProfile, pattern }) => ({
			id,
			priority,
			inProfile,
			inDocument: pattern.test(text)
		}))
	};
}

describe('held-out document quality', () => {
	it.each(releaseCases)(
		'keeps sparse Manual cover letter exports grounded ($id)',
		async (fixture) => {
			const sparse: ReleaseCase = {
				...fixture,
				profile: { ...fixture.profile, experience: [], leadership: [], education: [] }
			};
			const { artifacts } = await generateArtifacts(sparse, 'letter', null);
			for (const artifact of artifacts) {
				const text = artifact.text.normalize('NFC').replace(/\s+/g, ' ');
				expect(text).toContain(fixture.job.jobTitle!);
				expect(text).not.toMatch(/attached CV|CV em anexo|já faço/iu);
				expect(text.match(/would welcome|fico à disposição/giu)).toHaveLength(1);
			}
		}
	);

	it('keeps both employers attached to their own accomplishments in Manual letter exports', async () => {
		const fixture = releaseCases.find((entry) => entry.id === 'en-early-career-transit')!;
		const first = fixture.profile.experience[0]!;
		const [reconciliation, dashboards] = first.bullets;
		const multiRole: ReleaseCase = {
			...fixture,
			profile: {
				...fixture.profile,
				experience: [
					{ ...first, bullets: [reconciliation!] },
					{
						id: 'reporting',
						title: 'Reporting Apprentice',
						company: 'Willow Metrics',
						start: '2022',
						end: '2023',
						bullets: [dashboards!]
					}
				]
			}
		};
		const { artifacts } = await generateArtifacts(multiRole, 'letter', null);
		for (const artifact of artifacts) {
			const text = artifact.text.normalize('NFC').replace(/\s+/g, ' ');
			expect(text).toMatch(
				/Larch Depot.*2024.*2025.*18 shipment records.*Willow Metrics.*2022.*2023.*Metabase dashboards/
			);
		}
	});

	for (const fixture of releaseCases) {
		it(fixture.id, async () => {
			const history = candidateHistory(fixture.profile);
			for (const requirement of fixture.requirements) {
				expect(coverRequirement(requirement.term, history).status).toBe(
					requirement.inProfile ? 'covered' : 'gap'
				);
			}
			const report = [];
			for (const mode of modes) {
				const provider = mode === 'replay' ? replayProvider(fixture) : null;
				for (const document of documents) {
					const { result, artifacts } = await generateArtifacts(fixture, document, provider);
					expect(result.via, `${mode} ${document} generation mode`).toBe(
						mode === 'replay' ? 'llm' : 'deterministic'
					);
					const [pdf, docx] = artifacts;
					const score = scoreText(fixture, document, pdf!.text);
					expect(scoreText(fixture, document, docx!.text)).toEqual(score);
					report.push({
						mode,
						document,
						templateId: result.templateId,
						via: result.via,
						fallback: result.fallbackReason,
						promptVersion: result.trace?.promptVersion,
						promptHash: result.trace?.promptHash,
						warnings: [...new Set(result.status.warnings.map(({ kind }) => kind))],
						pdfPages: pdf!.pages,
						...score
					});
				}
			}
			process.stdout.write(
				`${JSON.stringify({
					fixture: fixture.id,
					version: FIXTURE_VERSION,
					replayModel,
					language: fixture.lang,
					environment: { platform: process.platform, node: process.version },
					results: report
				})}\n`
			);
			for (const row of report) {
				expect(row.language, `${row.mode} ${row.document} language`).toBe(fixture.lang);
				if (fixture.documents[row.document].completeEvidenceIn?.includes(row.mode)) {
					expect(row.omitted, `${row.mode} ${row.document} evidence omissions`).toEqual([]);
				}
			}
			const unsupported = report.flatMap(({ mode, document, unsupported }) =>
				unsupported.map((finding) => `${mode}.${document}.${finding}`)
			);
			const expected =
				process.env.INTRO_REQUIRE_CLEAN_DOCUMENTS === '1' ? [] : fixture.knownUnsupported;
			expect(unsupported, 'unsupported claims in both delivered formats').toEqual(expected);
		});
	}
});
