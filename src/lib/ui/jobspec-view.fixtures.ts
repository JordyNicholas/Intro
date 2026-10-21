import type { ApplicationJobSpec, JobTarget } from '$lib/domain/application';
import { emptyJobTarget } from '$lib/domain/application';
import {
	JOBSPEC_EXCERPT_CHARS,
	JOBSPEC_KEYWORD_MAX,
	JOBSPEC_MUST_HAVE_MAX,
	deriveApplicationJobSpec,
	jobSourceHash,
	normalizeApplicationJobSpec
} from '$lib/job/application-job-spec';

/** Test-only JobSpec desk cases. Do not import from product UI. */
export const JOBSPEC_FIXTURE_POSTING = `
Backend Engineer
Northwind Labs — Remote

About the role:
We are hiring a backend engineer to build APIs for operators who care about uptime.

Requirements:
- Java
- Spring Boot
- REST
- SQL
- Kafka
- Kubernetes

Nice to have:
- Open Finance
`.trim();

export const JOBSPEC_FIXTURE_POSTING_CHANGED = `${JOBSPEC_FIXTURE_POSTING}

Also required:
- TypeScript
`.trim();

function fixtureJob(rawText: string): JobTarget {
	return emptyJobTarget({
		source: 'paste',
		rawText,
		companyName: 'Northwind Labs',
		jobTitle: 'Backend Engineer',
		keywords: []
	});
}

function fixtureSpec(
	job: JobTarget,
	overrides: Partial<ApplicationJobSpec> = {}
): ApplicationJobSpec {
	return normalizeApplicationJobSpec({
		...deriveApplicationJobSpec(job),
		...overrides
	});
}

const derivedJob = fixtureJob(JOBSPEC_FIXTURE_POSTING);
const derivedSpec = deriveApplicationJobSpec(derivedJob);

export const JOBSPEC_FIXTURES = {
	derived: {
		job: derivedJob,
		jobSpec: derivedSpec
	},
	edited: {
		job: derivedJob,
		jobSpec: fixtureSpec(derivedJob, {
			keywords: ['java', 'spring-boot', 'uptime'],
			mustHave: ['Own production APIs'],
			excerpt: 'Northwind Labs is hiring a backend engineer.',
			edited: true,
			sourceHash: jobSourceHash(JOBSPEC_FIXTURE_POSTING)
		})
	},
	staleEdited: {
		job: fixtureJob(JOBSPEC_FIXTURE_POSTING_CHANGED),
		jobSpec: fixtureSpec(derivedJob, {
			keywords: ['java', 'hand-edited'],
			mustHave: ['Edited must-have from the posting'],
			excerpt: 'Edited excerpt of the posting.',
			edited: true,
			sourceHash: jobSourceHash(JOBSPEC_FIXTURE_POSTING)
		})
	},
	staleUnedited: {
		job: fixtureJob(JOBSPEC_FIXTURE_POSTING_CHANGED),
		jobSpec: fixtureSpec(derivedJob, {
			edited: false,
			sourceHash: jobSourceHash(JOBSPEC_FIXTURE_POSTING)
		})
	},
	empty: {
		job: emptyJobTarget({ source: 'paste', rawText: '', keywords: [] }),
		jobSpec: null
	},
	atLimit: {
		job: derivedJob,
		jobSpec: fixtureSpec(derivedJob, {
			keywords: Array.from({ length: JOBSPEC_KEYWORD_MAX }, (_, i) => `kw-${i}`),
			mustHave: Array.from({ length: JOBSPEC_MUST_HAVE_MAX }, (_, i) => `must-${i}`),
			excerpt: 'e'.repeat(JOBSPEC_EXCERPT_CHARS),
			edited: true,
			sourceHash: jobSourceHash(JOBSPEC_FIXTURE_POSTING)
		})
	}
} as const;
