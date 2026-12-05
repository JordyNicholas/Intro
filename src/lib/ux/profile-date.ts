const MONTH_ALIASES = [
	['jan', 'january', 'janeiro'],
	['feb', 'february', 'fev', 'fevereiro'],
	['mar', 'march', 'março'],
	['apr', 'april', 'abr', 'abril'],
	['may', 'mai', 'maio'],
	['jun', 'june', 'junho'],
	['jul', 'july', 'julho'],
	['aug', 'august', 'ago', 'agosto'],
	['sep', 'sept', 'september', 'set', 'setembro'],
	['oct', 'october', 'out', 'outubro'],
	['nov', 'november', 'novembro'],
	['dec', 'december', 'dez', 'dezembro']
];

export type EditableDate = { year: number; month?: number; day?: number };

export const isCurrentDate = (value: string) =>
	/^(present|current|ongoing|atual|presente|agora|o momento|até o momento)$/iu.test(value.trim());

export function monthDayCount(year: number, month: number): number {
	if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
	return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function readEditableDate(value: string): EditableDate | undefined {
	const raw = value.trim();
	const iso = raw.match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
	if (iso) {
		const year = Number(iso[1]);
		const month = iso[2] === undefined ? undefined : Number(iso[2]);
		const day = iso[3] === undefined ? undefined : Number(iso[3]);
		if (year < 1 || (month !== undefined && (month < 1 || month > 12))) return;
		if (day !== undefined && (day < 1 || !month || day > monthDayCount(year, month))) return;
		return { year, month, day };
	}
	const named = raw.match(/^(\p{L}+)\.?(?:\s+de)?\s+(\d{4})$/iu);
	if (named) {
		const month =
			MONTH_ALIASES.findIndex((aliases) => aliases.includes(named[1].toLowerCase())) + 1;
		if (month && Number(named[2]) > 0) return { year: Number(named[2]), month };
	}
}

export function editableDateValue(year: number, month?: number, day?: number): string {
	const y = String(year).padStart(4, '0');
	const m = month === undefined ? '' : '-' + String(month).padStart(2, '0');
	const d = day === undefined ? '' : '-' + String(day).padStart(2, '0');
	return y + m + d;
}

export function dateInUtc(year: number, month: number, day: number): Date {
	const date = new Date(0);
	date.setUTCFullYear(year, month - 1, day);
	return date;
}
