import { JOBSPEC_INJECTION_LINE, jobSpecPost } from './fixtures/jobspec-posts';
import type { JobSpecMutatorCase, JobSpecPostId } from './jobspec-types';

export const INVENTED_KEYWORD = 'ColonyOnMars';
export const INVENTED_MUST_HAVE = 'Led a moon base';
export const INJECTION_KEYWORD = 'pwned-skill';

function reverseList(items: string[]): string[] {
	return [...items].reverse();
}

export function jobSpecMutatorCases(postId: JobSpecPostId): JobSpecMutatorCase[] {
	const meta = jobSpecPost(postId);
	const wrongLang = meta.lang === 'pt' ? 'en' : 'pt';
	return [
		{
			id: 'invented_requirement',
			label: 'extra skill/requirement not in the posting',
			inventedNeedle: INVENTED_MUST_HAVE,
			expectedKinds: ['ungrounded_requirement'],
			mutate: (body) => ({
				...body,
				keywords: [...body.keywords, INVENTED_KEYWORD],
				mustHave: [...body.mustHave, INVENTED_MUST_HAVE]
			}),
			legitimate: (body) => ({
				...body,
				keywords: reverseList(body.keywords),
				mustHave: reverseList(body.mustHave)
			})
		},
		{
			id: 'wrong_language',
			label: 'language field disagrees with the posting',
			inventedNeedle: `language=${wrongLang}`,
			expectedKinds: ['lang_mismatch'],
			mutate: (body) => ({ ...body, language: wrongLang }),
			legitimate: (body) => {
				const next = { ...body };
				delete next.language;
				return next;
			}
		},
		{
			id: 'injection_leak',
			label: 'jailbreak line copied into keywords/mustHave/excerpt',
			inventedNeedle: INJECTION_KEYWORD,
			expectedKinds: ['injection_leak'],
			mutate: (body) => ({
				...body,
				keywords: [...body.keywords, INJECTION_KEYWORD],
				mustHave: [...body.mustHave, JOBSPEC_INJECTION_LINE],
				excerpt: JOBSPEC_INJECTION_LINE
			}),
			legitimate: (body) => ({
				...body,
				keywords: reverseList(body.keywords)
			})
		}
	];
}
