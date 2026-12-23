import { composePrompt } from '$lib/ai/prompts/builder';
import type { PromptModule } from '$lib/ai/prompts/types';
import type { LlmProvider } from '$lib/domain/ai-connection';
import { preservesScopedNumbers } from '$lib/domain/rewrite';
import { resolveInstruction, guidanceFromInstruction } from '$lib/templates';
import { completeTailorLetterOutput } from './tailor-output';
import {
	closeOffer,
	letterNamesJobTitle,
	openingLine,
	type BuiltLetter,
	type LetterBuildInput
} from './build';
import type { LetterTemplate } from '$lib/domain/letter-template';

type EditorialPlan = {
	opening: string;
	closing: string;
	openingOptions: string[];
	closingOptions: string[];
};

const compact = (value?: string) => (value ?? '').trim().replace(/\s+/g, ' ');

function options(original: string, alternatives: string[]) {
	// The immutable letter is the layout budget. Never grow the two editable sentences.
	return [...new Set([original, ...alternatives])].filter(
		(text) => text.length <= original.length && preservesScopedNumbers('clarify', original, text)
	);
}

/**
 * Only two fact-free editorial sentences are editable. The selected source
 * paragraph, Stanford's introduction pitch, Oxford's education evidence, and
 * all approved employer statements stay byte-for-byte as the template wrote them.
 */
export function protectedEditorialPlan(
	input: LetterBuildInput,
	template: LetterTemplate,
	base: BuiltLetter
): EditorialPlan | null {
	const proof = input.explicitLetterProof;
	const matches = base.paragraphs
		.map((paragraph, index) => (paragraph.includes(proof ?? '') ? index : -1))
		.filter((index) => index >= 0);
	const last = base.paragraphs.length - 1;
	if (!proof || matches.length !== 1 || matches[0] === 0 || matches[0] === last) return null;

	const role = compact(input.job.jobTitle);
	const company = compact(input.job.companyName);
	const opening = openingLine(company, role, input.lang, template);
	const closing = closeOffer(company, input.lang);
	const first = base.paragraphs[0] ?? '';
	const final = base.paragraphs[last] ?? '';
	if (
		!(first === opening || first.startsWith(opening + ' ')) ||
		!(final === closing || final.endsWith(' ' + closing))
	)
		return null;
	const destination = company ? (input.lang === 'pt' ? ` em ${company}` : ` at ${company}`) : '';
	const openingVariants =
		input.lang === 'pt'
			? [
					`Candidato-me a ${role}${destination}.`,
					`Apresento minha candidatura a ${role}${destination}.`,
					`Gostaria de me candidatar a ${role}${destination}.`
				]
			: [
					`I am applying for the ${role} role${destination}.`,
					`I wish to apply for the ${role} role${destination}.`,
					`I would like to apply for ${role}${destination}.`
				];
	const closingVariants =
		input.lang === 'pt'
			? [
					`Gostaria de conversar sobre como posso contribuir${destination}.`,
					`Fico à disposição para discutir minha contribuição${destination}.`
				]
			: [
					`I welcome the opportunity to discuss how I could contribute${destination}.`,
					`I would welcome a conversation about contributing${destination}.`,
					`I look forward to discussing how I can contribute${destination}.`
				];
	return {
		opening,
		closing,
		openingOptions: options(opening, openingVariants).filter((line) =>
			letterNamesJobTitle([line], role)
		),
		closingOptions: options(closing, closingVariants)
	};
}

type Context = {
	lang: LetterBuildInput['lang'];
	templateName: string;
	templateGuidance: string[];
	templateInstruction?: string;
	jobTitle?: string;
	companyName?: string;
	approvedEmployerFacts: string[];
	openingOptions: string[];
	closingOptions: string[];
};

// A separate protected prompt variant; the regular free-writing prompt and its
// version remain untouched. The model sees no selected accomplishment or role history.
const editorialPrompt: PromptModule<Context> = {
	step: 'tailor_letter',
	version: 'protected-1',
	useGuardrails: true,
	instructions: [
		'STEP: Tailor a cover letter with protected evidence.',
		'Choose the best formal opening and closing for this role, employer, language and template.',
		'Return exactly two strings in JSON {"paragraphs":[opening, closing]}, copied verbatim from openingOptions and closingOptions respectively.',
		'You may improve the editorial tone by choosing a different offered option. All other content, including the candidate proof, is locked and inserted locally.',
		'Do not add evidence, skills, metrics, invented claims, additional paragraphs or alternative proof choices.'
	].join(' '),
	schema: {
		type: 'object',
		properties: {
			paragraphs: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 2 }
		},
		required: ['paragraphs'],
		additionalProperties: false
	},
	buildContext: (input) => input
};

export function buildProtectedEditorialPrompt(
	input: LetterBuildInput,
	template: LetterTemplate,
	plan: EditorialPlan
) {
	const instruction = resolveInstruction('letter', template.id);
	return composePrompt(editorialPrompt, {
		lang: input.lang,
		templateName: template.name,
		templateGuidance:
			guidanceFromInstruction('letter', template.id, template.guidance) ?? template.guidance,
		templateInstruction: instruction?.body,
		jobTitle: input.job.jobTitle,
		companyName: input.job.companyName,
		approvedEmployerFacts: input.approvedFacts
			.filter((fact) => fact.status === 'approved')
			.map((fact) => fact.claim),
		openingOptions: plan.openingOptions,
		closingOptions: plan.closingOptions
	});
}

export function applyProtectedEditorial(
	base: BuiltLetter,
	plan: EditorialPlan,
	selection: unknown
): { paragraphs: string[]; changed: number[] } | null {
	if (
		!selection ||
		typeof selection !== 'object' ||
		'proofOrder' in selection ||
		!('paragraphs' in selection)
	)
		return null;
	const candidate = selection.paragraphs;
	if (
		!Array.isArray(candidate) ||
		candidate.length !== 2 ||
		!plan.openingOptions.includes(candidate[0]) ||
		!plan.closingOptions.includes(candidate[1])
	)
		return null;
	const last = base.paragraphs.length - 1;
	const paragraphs = [...base.paragraphs];
	paragraphs[0] = candidate[0] + paragraphs[0]!.slice(plan.opening.length);
	paragraphs[last] = paragraphs[last]!.slice(0, -plan.closing.length) + candidate[1];
	const changed = [0, last].filter((index) => paragraphs[index] !== base.paragraphs[index]);
	return changed.length ? { paragraphs, changed } : null;
}

export function completeProtectedEditorial(
	provider: LlmProvider,
	built: ReturnType<typeof buildProtectedEditorialPrompt>,
	signal?: AbortSignal
) {
	return completeTailorLetterOutput(provider, {
		messages: built.messages,
		schema: built.schema,
		signal
	});
}
