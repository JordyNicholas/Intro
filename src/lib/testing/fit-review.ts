import type { Application } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import { completeFitReview, getFitReview } from '$lib/fit/review';

/** Fixtures for tests of stages after Fit. Real product decisions always come from the person. */
export function withReviewedFit(application: Application, profile: Profile): Application {
	const state = getFitReview(application, profile);
	if (!state.rows.length) throw new Error('The test fixture must contain a reviewable posting');
	const decisions = state.rows.map(({ fingerprint, item }) => ({
		fingerprint,
		disposition: item.status === 'evidenced' ? ('supported' as const) : ('gap' as const)
	}));
	const ready = { ...application, fitReview: { decisions } };
	const fitReview = completeFitReview(getFitReview(ready, profile));
	if (!fitReview) throw new Error('Test fixture Fit could not be completed');
	return { ...ready, fitReview };
}
