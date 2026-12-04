import { describe, expect, it } from 'vitest';
import { createApplication, emptyJobTarget, markFitCompleted } from '$lib/domain/application';
import {
	applicationRows,
	emptyFilters,
	localDay,
	pageSize,
	toApplicationSummary
} from './application-list';

function row(id: string, company: string, title: string, created: Date, updated: Date) {
	return toApplicationSummary({
		...createApplication({
			job: emptyJobTarget({ companyName: company, jobTitle: title }),
			outputs: ['cv']
		}),
		id,
		createdAt: created.toISOString(),
		updatedAt: updated.toISOString()
	});
}

describe('Applications filtering', () => {
	const today = new Date(2026, 10, 10, 23, 59);
	const earlier = new Date(2026, 10, 4, 0, 0);
	const before = new Date(2026, 10, 3, 23, 59);
	const rows = [
		row('b', 'Café', 'Engenheira', before, today),
		row('a', 'Café', 'Engenheira', earlier, today),
		row('z', 'Other', 'Developer', today, before)
	];
	it('folds accents, combines advanced filters and breaks sort ties by ID', () => {
		const opts = {
			query: 'caFE',
			filters: { ...emptyFilters(), company: 'Café', position: 'engenheira' },
			status: 'all',
			sort: 'updated'
		} as const;
		expect(applicationRows(rows, opts, today).map((item) => item.id)).toEqual(['a', 'b']);
	});
	it('uses inclusive local calendar days, with separate created and updated fields', () => {
		const filters = { ...emptyFilters(), field: 'created', range: 'week' } as const;
		const opts = { query: '', filters, status: 'all', sort: 'created' } as const;
		expect(applicationRows(rows, opts, today).map((item) => item.id)).toEqual(['z', 'a']);
		expect(
			applicationRows(
				rows,
				{
					...opts,
					filters: { ...filters, range: 'custom', from: localDay(today), to: localDay(today) }
				},
				today
			).map((item) => item.id)
		).toEqual(['z']);
		expect(
			applicationRows(rows, { ...opts, filters: { ...filters, field: 'updated' } }, today).map(
				(item) => item.id
			)
		).toEqual(['a', 'b']);
	});
	it('distinguishes generated docs and finished fit-only from in-progress work', () => {
		const fit = createApplication({ job: emptyJobTarget(), outputs: [], fit: true });
		const draft = createApplication({ job: emptyJobTarget(), outputs: ['cv'], fit: true });
		expect(toApplicationSummary(fit).status).toBe('progress');
		expect(toApplicationSummary(markFitCompleted(fit)).status).toBe('fit');
		expect(toApplicationSummary(markFitCompleted(draft)).status).toBe('progress');
		expect(toApplicationSummary({ ...draft, status: 'generated' }).status).toBe('generated');
	});
	it('accepts only 10, 20, or 50 rows', () => {
		expect([10, 20, 50, 52, 0, NaN].map(pageSize)).toEqual([10, 20, 50, 20, 20, 20]);
	});
});
