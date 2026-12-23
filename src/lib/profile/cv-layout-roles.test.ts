import { expect, it } from 'vitest';
import type { CvLayout, CvLayoutLine } from './cv-layout';
import {
	mapCompleteDatedEmployerRoles,
	mayHaveDatedEmployerRoles,
	shouldRecoverDatedEmployerRoles
} from './cv-layout-roles';

const rows = [
	'Experience',
	'Example Studio | March 2023 - December 2024',
	'Platform Engineer',
	'- Automated staging release.',
	'Example Studio | January 2021 - February 2023',
	'Systems Analyst',
	'- Reviewed maintenance reports.',
	'Certifications',
	'Example Credential'
];

function layout(kind: CvLayout['kind'] = 'pdf'): CvLayout {
	return {
		kind,
		emptyPages: [],
		lines: rows.map((text, i): CvLayoutLine => ({
			id: String(i),
			text,
			kind: text.startsWith('-') ? 'list' : 'text',
			container: kind === 'pdf' ? 'p1' : 'body',
			precision: 'line',
			...(kind === 'pdf' ? { x: 32, y: 700 - 14 * i, page: 1 } : {})
		}))
	};
}
const text = rows.join('\n');

it.each(['pdf', 'docx'] as const)('maps only the entire section in %s', (kind) => {
	const candidates = mapCompleteDatedEmployerRoles(layout(kind), text)!;
	expect(
		candidates.map(({ company, title, bullets, start, end }) => ({
			company,
			title,
			bullets,
			start,
			end
		}))
	).toEqual([
		{
			company: 'Example Studio',
			title: 'Platform Engineer',
			bullets: ['Automated staging release.'],
			start: 'March 2023',
			end: 'December 2024'
		},
		{
			company: 'Example Studio',
			title: 'Systems Analyst',
			bullets: ['Reviewed maintenance reports.'],
			start: 'January 2021',
			end: 'February 2023'
		}
	]);
	expect(
		shouldRecoverDatedEmployerRoles(
			[
				{
					id: 'malformed',
					title: 'Example Studio',
					company: 'March 2023 · December 2024',
					bullets: []
				}
			],
			candidates
		)
	).toBe(true);
	expect(
		shouldRecoverDatedEmployerRoles(
			candidates.map(({ source: _source, ...candidate }, i) => ({ ...candidate, id: String(i) })),
			candidates
		)
	).toBe(false);
});

it.each([
	['separate lane', 5, { x: 300 }],
	['other page', 5, { container: 'p2', page: 2 }],
	['untrusted block', 5, { precision: 'block' }],
	['unmarked bullet', 6, { kind: 'text' }],
	['date contradiction', 4, { text: 'Example Studio | December 2023 - January 2023' }],
	['unrecognized role', 5, { text: 'Other company' }],
	['duplicate ID', 5, { id: '2' }]
] as const)('abstains on %s', (_label, index, change) => {
	const document = layout();
	document.lines[index] = { ...document.lines[index]!, ...change };
	// Require consistency with flat text even when the invalid geometry or
	// chronology is the only difference.
	expect(
		mapCompleteDatedEmployerRoles(document, document.lines.map((line) => line.text).join('\n'))
	).toBeUndefined();
});

it('does not discard another role, project, duplicate heading or continuation', () => {
	expect(mayHaveDatedEmployerRoles(text + '\nProjects\nProject | 2020 - 2021')).toBe(false);
	expect(mayHaveDatedEmployerRoles(text + '\nExperience')).toBe(false);
	expect(
		mapCompleteDatedEmployerRoles(
			layout(),
			text.replace('Certifications', 'Unmapped continuation\nCertifications')
		)
	).toBeUndefined();
	const document = layout('docx');
	document.lines[5]!.container = 'cell:1';
	expect(mapCompleteDatedEmployerRoles(document, text)).toBeUndefined();
});
