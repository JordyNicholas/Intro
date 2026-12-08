import type { Application } from '../domain/application';
import type { Profile } from '../domain/profile';
import { withReviewedFit } from './fit-review';
import type { AxeException, AxeTheme } from './axe';

export const AXE_THEMES = ['light', 'dark'] as const satisfies readonly AxeTheme[];

/** Narrow phone width used for the new-application wizard axe pass. */
export const AXE_WIZARD_NARROW_VIEWPORT = { width: 414, height: 896 } as const;

/** Same 414px pass for tailor / revise (component + GenerationView). */
export const AXE_TAILOR_NARROW_VIEWPORT = AXE_WIZARD_NARROW_VIEWPORT;

/** Same 414px pass for the JobSpec editor (component + desk). */
export const AXE_JOBSPEC_NARROW_VIEWPORT = AXE_WIZARD_NARROW_VIEWPORT;

export const AXE_STORAGE_KEYS = {
	theme: 'intro-theme-v1',
	connection: 'intro-ai-connection-v1',
	profile: 'intro-profile-v1:en',
	applications: 'intro-applications-v1'
} as const;

export const AXE_SAMPLE_APP_ID = 'axe-sample-app';

/** Synthetic drafts for the U-F0-8 desk axe scan — Jane Doe / Acme Cloud, no personal data. */
export const AXE_SAMPLE_CV_HTML = '<p>Jane Doe — Platform Engineer at Acme Cloud.</p>';
export const AXE_SAMPLE_LETTER_HTML = '<p>Dear Acme Cloud hiring team,</p>';

export type AxeRouteSetup = 'none' | 'manual-studio';

/** Q-F0-4 — current document UI routes that Playwright axe must visit. */
export type AxePageRoute = {
	id: string;
	path: string;
	/** Repo path of the SvelteKit `+page.svelte` this route covers. */
	file: string;
	setup: AxeRouteSetup;
	readyHeading: RegExp;
	themes: readonly AxeTheme[];
};

export const AXE_PAGE_ROUTES: readonly AxePageRoute[] = [
	{
		id: 'landing',
		path: '/',
		file: 'src/routes/+page.svelte',
		setup: 'none',
		readyHeading: /Turn one profile into role-fit introductions/i,
		themes: AXE_THEMES
	},
	{
		id: 'setup-ai',
		path: '/setup/ai',
		file: 'src/routes/setup/ai/+page.svelte',
		setup: 'none',
		readyHeading: /Connect your AI/i,
		themes: AXE_THEMES
	},
	{
		id: 'studio-home',
		path: '/app',
		file: 'src/routes/app/+page.svelte',
		setup: 'manual-studio',
		readyHeading: /Your applications/i,
		themes: AXE_THEMES
	},
	{
		id: 'profile',
		path: '/app/profile',
		file: 'src/routes/app/profile/+page.svelte',
		setup: 'manual-studio',
		readyHeading: /Jane Doe/i,
		themes: AXE_THEMES
	},
	{
		id: 'templates',
		path: '/app/templates',
		file: 'src/routes/app/templates/+page.svelte',
		setup: 'manual-studio',
		readyHeading: /CV models/i,
		themes: AXE_THEMES
	},
	{
		id: 'application-new',
		path: '/app/applications/new',
		file: 'src/routes/app/applications/new/+page.svelte',
		setup: 'manual-studio',
		readyHeading: /Target the job/i,
		themes: AXE_THEMES
	},
	{
		id: 'application-desk',
		path: `/app/applications/${AXE_SAMPLE_APP_ID}`,
		file: 'src/routes/app/applications/[id]/+page.svelte',
		setup: 'manual-studio',
		readyHeading: /Platform Engineer/i,
		themes: AXE_THEMES
	}
];

/**
 * Non-document surfaces. `/api/*` needs a live LLM/key for some handlers;
 * axe scans HTML documents, so these stay out of the Playwright list.
 */
export const AXE_EXCLUDED_SURFACES: readonly {
	id: string;
	glob: string;
	reason: string;
}[] = [
	{
		id: 'api-handlers',
		glob: 'src/routes/api/**/+server.ts',
		reason:
			'JSON API handlers, not document UI. LLM/key routes (`/api/ai/*`, generate, ingest) are covered by unit tests and the Manual-only e2e fixtures instead of live keys.'
	},
	{
		id: 'dev-harness',
		glob: 'src/routes/dev/harness/+page.svelte',
		reason:
			'Dev-only visual harness (U-F0-7b). Load returns 404 when `!dev`. Not product document UI; axe stays on AXE_PAGE_ROUTES.'
	}
];

/**
 * Named serious/critical waivers. Product UI is unchanged in U-F0-7a;
 * add/remove rows via docs/testing.md. Follow-up track: U-F0-8 / Q-F0.
 * Each `selector` is an exact axe `node.target` string — one node per entry.
 */
export const AXE_ROUTE_EXCEPTIONS: readonly AxeException[] = [];

const FIXED_AT = '2026-01-15T12:00:00.000Z';

/** Synthetic studio session — Jane Doe / Acme Cloud, no personal data, no API key. */
export function axeManualStudioState(theme: AxeTheme): Record<string, string> {
	const state = {
		[AXE_STORAGE_KEYS.theme]: theme,
		[AXE_STORAGE_KEYS.connection]: JSON.stringify({
			kind: 'manual',
			provider: 'manual',
			status: 'manual'
		}),
		[AXE_STORAGE_KEYS.profile]: JSON.stringify({
			id: 'axe-profile',
			updatedAt: FIXED_AT,
			identity: {
				fullName: 'Jane Doe',
				headline: 'Platform Engineer',
				email: 'jane@example.com'
			},
			summary: 'Builds reliable platforms.',
			experience: [
				{
					id: 'e1',
					title: 'SWE',
					company: 'Acme Cloud',
					bullets: ['Shipped the billing API']
				}
			],
			education: [],
			skills: ['TypeScript', 'platform'],
			languages: ['English'],
			links: [],
			rawSources: [],
			needsUserInput: []
		}),
		[AXE_STORAGE_KEYS.applications]: JSON.stringify([
			{
				id: AXE_SAMPLE_APP_ID,
				profileId: 'axe-profile',
				createdAt: FIXED_AT,
				updatedAt: FIXED_AT,
				label: 'Platform Engineer · Acme Cloud',
				job: {
					source: 'paste',
					rawText: 'Acme Cloud is hiring a Platform Engineer. We build data platforms.',
					companyName: 'Acme Cloud',
					jobTitle: 'Platform Engineer',
					keywords: ['platform', 'TypeScript']
				},
				companyFacts: [
					{
						id: 'f1',
						claim: 'Acme Cloud builds data platforms.',
						sourceType: 'job_post',
						status: 'approved',
						via: 'deterministic'
					}
				],
				outputs: ['cv', 'letter'],
				status: 'ready_to_generate',
				lang: 'en',
				templateId: 'harvard-college',
				letterTemplateId: 'harvard-mcs'
			}
		])
	};
	const [app] = JSON.parse(state[AXE_STORAGE_KEYS.applications]) as Application[];
	const profile = JSON.parse(state[AXE_STORAGE_KEYS.profile]) as Profile;
	state[AXE_STORAGE_KEYS.applications] = JSON.stringify([withReviewedFit(app!, profile)]);
	return state;
}

export function axePublicState(theme: AxeTheme): Record<string, string> {
	return {
		[AXE_STORAGE_KEYS.theme]: theme
	};
}

/** Same studio session with CV and letter HTML so LetterEditor mounts on the desk. */
export function axeManualStudioDraftState(theme: AxeTheme): Record<string, string> {
	const state = axeManualStudioState(theme);
	const apps = JSON.parse(state[AXE_STORAGE_KEYS.applications]) as Array<Record<string, unknown>>;
	const [first] = apps;
	if (!first) {
		throw new Error('axe sample application is missing');
	}
	apps[0] = {
		...first,
		status: 'generated',
		cvHtml: AXE_SAMPLE_CV_HTML,
		letterHtml: AXE_SAMPLE_LETTER_HTML
	};
	return {
		...state,
		[AXE_STORAGE_KEYS.applications]: JSON.stringify(apps)
	};
}
