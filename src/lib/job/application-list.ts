import type { Application } from '$lib/domain/application';

export const pageSizes = [10, 20, 50] as const;
export type PageSize = (typeof pageSizes)[number];
export type ListStatus = 'progress' | 'fit' | 'generated';
export type ListSort = 'updated' | 'created' | 'position';
export type DateField = 'updated' | 'created';
export type DateRange = 'any' | 'week' | 'month' | 'custom';
export type ApplicationFilters = {
	company: string;
	position: string;
	field: DateField;
	range: DateRange;
	from: string;
	to: string;
};

export const emptyFilters = (): ApplicationFilters => ({
	company: '',
	position: '',
	field: 'updated',
	range: 'any',
	from: '',
	to: ''
});

function fold(value: string) {
	return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

export function localDay(date: Date): string {
	const pad = (value: number) => String(value).padStart(2, '0');
	return Number.isNaN(date.valueOf())
		? ''
		: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toApplicationSummary(app: Application) {
	const position = app.job.jobTitle?.trim() || app.label;
	const company = app.job.companyName?.trim() || '';
	const status: ListStatus =
		app.outputs.length === 0 && app.fit?.enabled && app.fit.completedAt
			? 'fit'
			: app.status === 'generated'
				? 'generated'
				: 'progress';
	return {
		id: app.id,
		position,
		company,
		status,
		positionKey: fold(position),
		companyKey: fold(company),
		created: app.createdAt,
		updated: app.updatedAt,
		createdDay: localDay(new Date(app.createdAt)),
		updatedDay: localDay(new Date(app.updatedAt))
	};
}
export type ApplicationSummary = ReturnType<typeof toApplicationSummary>;

export function hasDateFilter(f: ApplicationFilters): boolean {
	return f.range !== 'any' && (f.range !== 'custom' || Boolean(f.from || f.to));
}

export function applicationRows(
	summaries: readonly ApplicationSummary[],
	options: {
		query: string;
		filters: ApplicationFilters;
		status: ListStatus | 'all';
		sort: ListSort;
	},
	now = new Date()
): ApplicationSummary[] {
	const { query, filters: f, status, sort } = options;
	const search = fold(query);
	const company = fold(f.company);
	const position = fold(f.position);
	let from = f.range === 'custom' ? f.from : '';
	let to = f.range === 'custom' ? f.to : '';
	if (f.range === 'week' || f.range === 'month') {
		const start = new Date(now);
		start.setDate(start.getDate() - (f.range === 'week' ? 6 : 29));
		from = localDay(start);
		to = localDay(now);
	}
	const hasRange = Boolean(from || to);
	const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
	return summaries
		.filter((row) => {
			if (status !== 'all' && row.status !== status) return false;
			if (search && !row.companyKey.includes(search) && !row.positionKey.includes(search))
				return false;
			if (!row.companyKey.includes(company) || !row.positionKey.includes(position)) return false;
			if (!hasRange) return true;
			const date = f.field === 'created' ? row.createdDay : row.updatedDay;
			return Boolean(date) && (!from || date >= from) && (!to || date <= to);
		})
		.sort(
			(a, b) =>
				(sort === 'position' ? compare(a.positionKey, b.positionKey) : compare(b[sort], a[sort])) ||
				compare(a.id, b.id)
		);
}

export function pageSize(value: number): PageSize {
	return value === 10 || value === 50 ? value : 20;
}
