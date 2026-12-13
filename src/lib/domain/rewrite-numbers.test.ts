import { describe, expect, it } from 'vitest';
import { preservesScopedNumbers } from './rewrite';

describe('scoped rewrite numbers', () => {
	it.each([
		['In 2023 the app improved by 20.5%.', 'In 2023, the app improved by 20.5 %.'],
		['De 2020–2023, economizei R$ 1.250,50.', 'De 2020 – 2023, poupei R$1.250,50.'],
		['Updated 05/2024 totals of −2%.', 'Revised the 05/2024 totals of -2%.'],
		['Built the billing API.', 'Delivered the billing API.'],
		['Reduced runtime from 12 minutes to 4 minutes.', 'Cut runtime from 12 to 4 min.'],
		['Caiu de 12 minutos para 4 minutos.', 'Caiu de 12 a 4 min.'],
		['Reduced runtime from 1 hour to 5 minutes.', 'Cut runtime from 1 h to 5 min.'],
		['Ran a 4-second task.', 'Ran a 4 s task.'],
		['Closed 12 issues and improved runtime by 4 seconds.', 'Closed 12 issues; saved 4 sec.']
	])('accepts an unchanged sequence: %s', (original, proposal) => {
		expect(preservesScopedNumbers('clarify', original, proposal)).toBe(true);
		expect(preservesScopedNumbers('shorten', original, proposal)).toBe(true);
	});

	it.each([
		['Cut latency by 20%.', 'Cut latency by 40%.'],
		['Reduced churn by 20%.', 'Reduced churn by 20 points.'],
		['Reviewed spending of R$ 1.250,50.', 'Reviewed spending of US$ 1.250,50.'],
		['Entreguei em 2022.', 'Entreguei em 2024.'],
		['Fixed 12 bugs in 2024.', 'Fixed bugs in 2024.'],
		['Improved the build.', 'Improved the build by 30%.'],
		['Moved from 12 to 18.', 'Moved from 18 to 12.'],
		['Reduced −2% in May.', 'Reduced 2% in May.'],
		['Released 05/2024.', 'Released 06/2024.'],
		['Cut runtime from 12 to 4 minutes.', 'Cut runtime from 12 to 4 seconds.'],
		['Caiu de 12 para 4 minutos.', 'Caiu de 12 para 4.'],
		['Cut runtime from 1 hour to 5 minutes.', 'Cut runtime from 1 to 5 minutes.'],
		['Cut runtime by 5 minutes.', 'Cut runtime by 5ms.'],
		['Completed 4 projects.', 'Completed 4 months.']
	])('rejects a changed sequence: %s', (original, proposal) => {
		expect(preservesScopedNumbers('clarify', original, proposal)).toBe(false);
		expect(preservesScopedNumbers('shorten', original, proposal)).toBe(false);
	});

	it('does not change the legacy Rewrite contract', () => {
		expect(preservesScopedNumbers('rewrite', 'Version 2.', 'Version 3.')).toBe(true);
	});
});
