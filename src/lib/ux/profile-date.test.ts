import { describe, expect, it } from 'vitest';
import { editableDateValue, isCurrentDate, readEditableDate } from './profile-date';

describe('editable profile dates', () => {
	it('does not add unknown month or day data', () => {
		expect(editableDateValue(2018)).toBe('2018');
		expect(editableDateValue(2018, 4)).toBe('2018-04');
		expect(editableDateValue(2018, 4, 3)).toBe('2018-04-03');
		expect(readEditableDate('2018')).toEqual({ year: 2018 });
	});
	it('recognizes existing English and Portuguese months without altering the source string', () => {
		expect(readEditableDate('April 2018')).toEqual({ year: 2018, month: 4 });
		expect(readEditableDate('março de 2018')).toEqual({ year: 2018, month: 3 });
		expect(isCurrentDate('o momento')).toBe(true);
		expect(readEditableDate('Summer 2018')).toBeUndefined();
	});
	it('rejects impossible ISO selections', () => {
		expect(readEditableDate('2024-02-29')?.day).toBe(29);
		expect(readEditableDate('2025-02-29')).toBeUndefined();
		expect(readEditableDate('2024-13')).toBeUndefined();
	});
});
