import { Buffer } from 'node:buffer';
import { Document, Packer, Paragraph } from 'docx';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { expect, it, vi } from 'vitest';
import { POST as ingestJob } from '../../../routes/api/job/ingest/+server';
import { POST as ingestProfileFile } from '../../../routes/api/profile/ingest-file/+server';
import { POST as ingestProfilePaste } from '../../../routes/api/profile/ingest-paste/+server';
import { FIXTURE_VERSION, releaseCases, type ReleaseCase } from './fixtures';
import { round, summarize, warmRuns } from './performance-metrics';

vi.mock('$lib/job/fetch-page', () => ({
	fetchPageText: vi.fn(async () => ({
		ok: false,
		code: 'timeout',
		message: 'Simulated immediate timeout'
	}))
}));

function profileLines({ id, lang, profile }: ReleaseCase): string[] {
	const { fullName, email } = profile.identity;
	if (!fullName || !email) throw new Error(`Incomplete intake fixture identity: ${id}`);
	return [
		fullName,
		email,
		lang === 'en' ? 'Experience' : 'Experiência',
		...profile.experience.flatMap(({ title, company, start, end, bullets }) => {
			if (!title || !company || !start || !end || !bullets.length) {
				throw new Error(`Incomplete intake fixture role: ${id}`);
			}
			return [`${company} | ${start} – ${end}`, title, ...bullets.map((bullet) => `- ${bullet}`)];
		}),
		lang === 'en' ? 'Skills' : 'Habilidades',
		profile.skills.join(', ')
	];
}

async function profilePdf(lines: string[]) {
	const document = await PDFDocument.create();
	const font = await document.embedFont(StandardFonts.Helvetica);
	const fontSize = 10;
	const linesPerPage = 30;
	for (let offset = 0; offset < lines.length; offset += linesPerPage) {
		const page = document.addPage([595.28, 841.89]);
		for (const [row, line] of lines.slice(offset, offset + linesPerPage).entries()) {
			expect(font.widthOfTextAtSize(line, fontSize)).toBeLessThan(page.getWidth() - 80);
			page.drawText(line, { x: 40, y: page.getHeight() - 44 - row * 14, font, size: fontSize });
		}
	}
	return { bytes: await document.save(), pages: document.getPageCount() };
}

function postProfileFile(bytes: Uint8Array, name: string, type: string, lang: ReleaseCase['lang']) {
	const form = new FormData();
	form.set('file', new File([new Uint8Array(bytes)], name, { type }));
	form.set('lang', lang);
	return new Request('http://localhost/api/profile/ingest-file', { method: 'POST', body: form });
}

function postJson(path: string, value: unknown): Request {
	return new Request(`http://localhost/api/${path}`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(value)
	});
}

type Handler = (event: { request: Request }) => Response | Promise<Response>;
const docxType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

it('measures the actual Manual intake handlers without network or personal data', async () => {
	const outbound = vi
		.spyOn(globalThis, 'fetch')
		.mockRejectedValue(new Error('Network not allowed'));
	try {
		for (const fixture of releaseCases) {
			const { id, lang, job, profile } = fixture;
			const lines = profileLines(fixture);
			const pastedProfile = lines.join('\n');
			const docx = await Packer.toBuffer(
				new Document({ sections: [{ children: lines.map((text) => new Paragraph(text)) }] })
			);
			const pdf = await profilePdf(lines);
			const expectedProfile = {
				ok: true,
				via: 'deterministic',
				profile: {
					identity: { fullName: profile.identity.fullName, email: profile.identity.email },
					experience: expect.arrayContaining(
						profile.experience.map(({ company, title, start, end, bullets }) =>
							expect.objectContaining({
								company,
								title,
								start,
								end,
								bullets: expect.arrayContaining(bullets)
							})
						)
					)
				}
			};
			const jobBody = { text: job.rawText, jobTitle: job.jobTitle, assist: false };
			const expectedJob = {
				ok: true,
				job: { source: 'paste', rawText: job.rawText, jobTitle: job.jobTitle }
			};
			const cases = [
				{
					name: 'profile-paste',
					handler: ingestProfilePaste as Handler,
					request: () =>
						postJson('profile/ingest-paste', { text: pastedProfile, lang, assist: false }),
					inputBytes: Buffer.byteLength(pastedProfile),
					expected: expectedProfile
				},
				{
					name: 'profile-docx',
					handler: ingestProfileFile as Handler,
					request: () => postProfileFile(docx, 'synthetic.docx', docxType, lang),
					inputBytes: docx.length,
					expected: { ...expectedProfile, parser: 'cv' }
				},
				{
					name: 'profile-pdf',
					handler: ingestProfileFile as Handler,
					request: () => postProfileFile(pdf.bytes, 'synthetic.pdf', 'application/pdf', lang),
					inputBytes: pdf.bytes.length,
					pages: pdf.pages,
					expected: { ...expectedProfile, parser: 'cv' }
				},
				{
					name: 'job-paste',
					handler: ingestJob as Handler,
					request: () => postJson('job/ingest', jobBody),
					inputBytes: Buffer.byteLength(job.rawText),
					expected: { ...expectedJob, outcome: { source: 'paste', assistance: 'off' } }
				},
				{
					name: 'job-paste-after-simulated-timeout',
					handler: ingestJob as Handler,
					request: () =>
						postJson('job/ingest', { ...jobBody, url: 'https://example.com/jobs/test' }),
					inputBytes: Buffer.byteLength(job.rawText),
					expected: {
						...expectedJob,
						outcome: { source: 'paste_fallback', assistance: 'off', fetchFailure: 'timeout' }
					}
				}
			];
			for (const { name, handler, request, inputBytes, pages, expected } of cases) {
				const samples: number[] = [];
				for (let run = 0; run <= warmRuns; run++) {
					const input = request();
					const start = performance.now();
					const response = await handler({ request: input });
					samples.push(performance.now() - start);
					// Don’t count incomplete output as a faster import.
					expect(response.status).toBe(200);
					expect(await response.json()).toMatchObject(expected);
				}
				const [first, ...warm] = samples;
				process.stdout.write(
					`${JSON.stringify({
						kind: 'synthetic-intake-performance',
						fixture: id,
						fixtureVersion: FIXTURE_VERSION,
						environment: { platform: process.platform, arch: process.arch, node: process.version },
						mode: 'manual',
						intake: name,
						inputBytes,
						pages,
						firstMs: round(first!),
						warmRuns,
						warmMs: summarize(warm)
					})}\n`
				);
			}
		}
		expect(outbound).not.toHaveBeenCalled();
	} finally {
		outbound.mockRestore();
	}
}, 90_000);
