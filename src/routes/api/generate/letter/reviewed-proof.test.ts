import { expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { createApplication, type JobTarget } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { deriveApplicationJobSpec } from '$lib/job/application-job-spec';
import { getFitReview, completeFitReview } from '$lib/fit/review';
import { downloadLetterPdf, downloadLetterDocx } from '$lib/letter/export';
import { saveBlob } from '$lib/export/save-blob';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { POST } from './+server';

vi.mock('$lib/export/save-blob', () => ({ saveBlob: vi.fn() }));

const profile = emptyProfile({
	id: 'candidate',
	identity: { fullName: 'Alex Example', email: 'alex@example.com' },
	experience: [
		{
			id: 'north',
			title: 'Engineer',
			company: 'Northline',
			bullets: ['Reduced onboarding from 12 to 4 minutes']
		},
		{
			id: 'birch',
			title: 'Engineer',
			company: 'Birch',
			bullets: ['Built a TypeScript integration processing 30,000 records']
		},
		{
			id: 'cedar',
			title: 'Engineer',
			company: 'Cedar',
			bullets: ['Reduced PostgreSQL reporting time by 35%']
		},
		{
			id: 'dune',
			title: 'Engineer',
			company: 'Dune',
			bullets: ['Wrote cloud service documentation']
		}
	]
});

it.each([
	{
		requirement: 'TypeScript',
		employer: 'Birch',
		proof: '30,000',
		excluded: ['Northline', 'Cedar', 'Dune']
	},
	{
		requirement: 'PostgreSQL',
		employer: 'Cedar',
		proof: '35%',
		excluded: ['Northline', 'Birch', 'Dune']
	},
	{
		requirement: 'cloud provisioning',
		employer: '',
		proof: '',
		excluded: ['Northline', 'Birch', 'Cedar', 'Dune', 'Kubernetes', 'cloud provisioning']
	}
])(
	'exports only supported role proof for $requirement',
	async ({ requirement, employer, proof, excluded }) => {
		const mustHave = [requirement, 'Kubernetes'];
		const job: JobTarget = {
			source: 'paste',
			jobTitle: 'Platform Engineer',
			companyName: 'Target Studio',
			rawText: 'Platform Engineer\nRequired: ' + mustHave.join(', '),
			keywords: []
		};
		let application = createApplication({
			job,
			outputs: ['letter'],
			fit: true,
			letterTemplateId: 'harvard-mcs',
			lang: 'en',
			jobSpec: { ...deriveApplicationJobSpec(job), mustHave, keywords: [], edited: true }
		});
		const state = getFitReview(application, profile);
		const decisions = state.rows.map(({ fingerprint, item }) => ({
			fingerprint,
			disposition:
				item.status === 'evidenced'
					? ('supported' as const)
					: item.status === 'weak'
						? ('partial' as const)
						: ('gap' as const),
			note: item.status === 'weak' ? 'Related, but not established' : undefined
		}));
		expect(decisions.map(({ disposition }) => disposition)).toEqual([
			employer ? 'supported' : 'partial',
			'gap'
		]);
		application = { ...application, fitReview: { decisions } };
		const fitReview = completeFitReview(getFitReview(application, profile));
		expect(fitReview).toBeDefined();
		const request = new Request('http://localhost/api/generate/letter', {
			method: 'POST',
			body: JSON.stringify({
				application: { ...application, fitReview },
				profile,
				connection: { kind: 'manual', provider: 'manual', status: 'manual' }
			})
		});
		const response = await POST({ request } as Parameters<typeof POST>[0]);
		expect(response.status).toBe(200);
		const out = await response.json();
		expect(out).toMatchObject({ ok: true, via: 'deterministic', letterTemplateId: 'harvard-mcs' });
		const saves = vi.mocked(saveBlob);
		saves.mockClear();
		await downloadLetterPdf({ html: out.html, filename: 'letter.pdf' });
		await downloadLetterDocx({ html: out.html, filename: 'letter.docx' });
		expect(saves.mock.calls.map(([, filename]) => filename)).toEqual(['letter.pdf', 'letter.docx']);
		for (const [blob, filename] of saves.mock.calls) {
			const bytes = new Uint8Array(await blob.arrayBuffer());
			if (filename.endsWith('.pdf')) expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
			const { text } = await extractTextFromFile(bytes, filename);
			const normalized = text.replace(/\s+/g, ' ');
			expect(normalized).toContain('Platform Engineer');
			if (employer) {
				expect(normalized).toContain('at ' + employer);
				expect(normalized.indexOf(proof)).toBeGreaterThan(normalized.indexOf('at ' + employer));
			}
			for (const phrase of excluded) expect(normalized).not.toContain(phrase);
		}
	}
);
