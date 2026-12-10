export const MAX_CV_PAGES = 2;

export class CvPageLimitError extends Error {
	constructor(readonly pages: number) {
		super(`The CV uses ${pages} pages (maximum ${MAX_CV_PAGES}).`);
		this.name = 'CvPageLimitError';
	}
}

export function enforceCvPageLimit(pages: number): void {
	if (pages > MAX_CV_PAGES) throw new CvPageLimitError(pages);
}
