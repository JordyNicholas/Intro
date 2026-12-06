import { describe, expect, it } from 'vitest';
import type { CvLayout, CvLayoutLine } from './cv-layout';
import { mapStackedPtRoles, mayHaveStackedPtRoles } from './cv-stacked-roles';

const rows: [string, kind?: CvLayoutLine['kind'], indent?: number][] = [
	['Experiência profissional'],
	['Vento Turquesa'],
	['Analista de Dados'],
	['março de 2023 – Atual'],
	['• Revisou os relatórios', 'list'],
	['de faturamento', 'text', 12],
	['• Criou um painel de compras', 'list'],
	['Estação Nuvem'],
	['Auxiliar de Logística'],
	['2021-02 – 2023-02'],
	['• Conferiu o inventário', 'list'],
	['Habilidades'],
	['Planilhas']
];

function document(kind: 'pdf' | 'docx' = 'pdf'): CvLayout {
	const isPdf = kind === 'pdf';
	return {
		kind,
		emptyPages: [],
		lines: rows.map(([text, kind = 'text', indent = 0], index) => ({
			id: String(index),
			container: isPdf ? 'p1' : 'body',
			...(isPdf ? { page: 1, x: 50 + indent, y: 700 - index * 16 } : {}),
			text,
			kind,
			precision: 'line'
		}))
	};
}

describe('stacked PT role fallback', () => {
	it('preselects complete standalone PT date ranges only in experience', () => {
		const input = rows.map(([text]) => text).join('\n');
		expect(mayHaveStackedPtRoles(input)).toBe(true);
		expect(mayHaveStackedPtRoles(input.replace('Experiência profissional', 'Experience'))).toBe(
			false
		);
		expect(
			mayHaveStackedPtRoles(input.replace('2021-02 – 2023-02', 'Estação Nuvem | 2021 – 2023'))
		).toBe(false);
		expect(mayHaveStackedPtRoles(input.replace('Estação Nuvem', 'Formação'))).toBe(false);
	});

	it('preserves dates, explicit bullets, and an indented PDF continuation', () => {
		expect(mapStackedPtRoles(document())).toEqual([
			{
				company: 'Vento Turquesa',
				title: 'Analista de Dados',
				start: 'março de 2023',
				end: 'Atual',
				bullets: ['Revisou os relatórios de faturamento', 'Criou um painel de compras']
			},
			{
				company: 'Estação Nuvem',
				title: 'Auxiliar de Logística',
				start: '2021-02',
				end: '2023-02',
				bullets: ['Conferiu o inventário']
			}
		]);
	});

	it.each([
		['a title in another column', 8, { x: 260 }],
		['a title from an image recovery block', 8, { precision: 'block' }],
		['a title from a different page', 8, { page: 2, container: 'p2' }],
		['an ambiguous employer that reads like a job title', 7, { text: 'Analista de Logística' }],
		['a reversed date range', 9, { text: '2024 – 2021' }],
		['an invalid numeric month', 9, { text: '2021-13 – 2023-01' }],
		['unmarked bullet text', 10, { kind: 'text', text: 'Conferiu o inventário' }]
	] as const)('abstains on %s without returning the first role alone', (_label, index, changed) => {
		const layout = document();
		layout.lines[index] = { ...layout.lines[index]!, ...changed };
		expect(mapStackedPtRoles(layout)).toBeUndefined();
	});

	it('does not cross a DOCX table-cell boundary', () => {
		const layout = document('docx');
		layout.lines.splice(5, 1);
		expect(mapStackedPtRoles(layout)).toHaveLength(2);
		layout.lines[7] = { ...layout.lines[7]!, container: 'cell:1' };
		expect(mapStackedPtRoles(layout)).toBeUndefined();
	});
});
