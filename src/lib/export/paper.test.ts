import { describe, expect, it } from 'vitest';
import { Packer } from 'docx';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createCvDocument } from '$lib/cv/export';
import { createLetterDocument } from '$lib/letter/export';
import { docxPage, marginsFor, paperForTemplate } from './paper';

function documentXml(bytes: Buffer): string {
	const dir = mkdtempSync(join(tmpdir(), 'intro-docx-'));
	const file = join(dir, 'doc.docx');
	writeFileSync(file, bytes);
	const unzipped = spawnSync('unzip', ['-p', file, 'word/document.xml'], { encoding: 'utf8' });
	if (unzipped.status !== 0) {
		return readFileSync(file).toString('latin1');
	}
	return unzipped.stdout;
}

describe('paper for each model', () => {
	it('uses A4 for Oxford, Europass, and BR, and US Letter for US models', () => {
		expect(paperForTemplate('oxford-traditional').kind).toBe('a4');
		expect(paperForTemplate('europass').kind).toBe('a4');
		expect(paperForTemplate('br-estrategico').kind).toBe('a4');
		expect(paperForTemplate('br-formal').kind).toBe('a4');
		expect(paperForTemplate('europass-motivation').kind).toBe('a4');
		expect(paperForTemplate('harvard-college').kind).toBe('letter');
		expect(paperForTemplate('stanford-career').kind).toBe('letter');
		expect(paperForTemplate('yale-ocs').kind).toBe('letter');
		expect(paperForTemplate('harvard-mcs').kind).toBe('letter');
	});

	it('keeps Stanford CV margins at one inch and letter margins wider than the CV', () => {
		expect(marginsFor('cv', 'stanford-career').left).toBeGreaterThanOrEqual(72);
		expect(marginsFor('cv', 'harvard-college').left).toBeGreaterThanOrEqual(54);
		expect(marginsFor('letter', 'harvard-mcs').left).toBeGreaterThan(
			marginsFor('cv', 'harvard-college').left
		);
		expect(marginsFor('letter', 'br-formal').left).toBe(marginsFor('letter', 'br-formal').right);
	});
});

describe('DOCX page setup', () => {
	it('writes A4 size and margins for a BR CV', async () => {
		const page = docxPage('cv', 'br-estrategico');
		expect(page.size.width).toBe(11906);
		expect(page.size.height).toBe(16838);
		expect(page.margin.left).toBe(1080);
		const bytes = await Packer.toBuffer(
			createCvDocument(
				'<div data-template-id="br-estrategico" data-cv-density="balanced"><h1>Ana</h1><h2>Experiência</h2><p>Empresa Exemplo</p></div>'
			)
		);
		const xml = documentXml(Buffer.from(bytes));
		expect(xml).toContain('11906');
		expect(xml).toContain('16838');
		expect(xml).toContain('Times New Roman');
		expect(xml).not.toContain('Calibri');
	});

	it('writes US Letter size for a Harvard letter', async () => {
		const page = docxPage('letter', 'harvard-mcs');
		expect(page.size.width).toBe(12240);
		expect(page.size.height).toBe(15840);
		expect(page.margin.left).toBe(1440);
		const bytes = await Packer.toBuffer(
			createLetterDocument(
				'<div data-template-id="harvard-mcs" data-letter-length="standard"><p><strong>Ada Lovelace</strong></p><p>Dear team,</p></div>'
			)
		);
		const xml = documentXml(Buffer.from(bytes));
		expect(xml).toContain('12240');
		expect(xml).toContain('15840');
		expect(xml).toContain('Times New Roman');
	});
});
