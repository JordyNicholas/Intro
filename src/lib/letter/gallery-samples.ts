import type { LetterTemplate } from '$lib/domain/letter-template';
import { renderLetterDocument } from './build';
import { johnDoeSampleProfile } from '$lib/cv/sample-profile';

/** Original sample copy for the gallery only. The candidate and Example Works are fictional.
 * Each letter demonstrates a specific template's emphasis using the same candidate experience. */
const samples: Record<string, readonly string[]> = {
	'harvard-mcs': [
		'I am applying for the Software Engineer role at Example Works. I would bring experience making complex account setup easier to use.',
		'At Northwind Labs, I led a redesign of onboarding. I worked with designers to identify where customers got stuck and delivered changes with the engineering team. The revised flow cut time to first value by 28%.',
		'I would welcome the opportunity to discuss how I could bring that approach to Example Works. Thank you for considering my application.'
	],
	'stanford-career': [
		'I am applying for the Software Engineer role at Example Works. My work has combined product engineering with the day-to-day work of helping a team ship reliably.',
		'At Northwind Labs, I owned TypeScript services and mentored three engineers. Introducing structured code reviews gave us a regular way to discuss implementation decisions before changes shipped.',
		'I would be glad to walk you through a code review example and discuss how I could contribute to your team. Thank you for your time.'
	],
	'oxford-traditional': [
		'I would like to be considered for the Software Engineer role at Example Works.',
		'I am interested in work that brings engineering and design together. The opportunity to build user-facing software is what drew me to this role.',
		'I would offer three relevant strengths: product delivery through my work on onboarding, service development through TypeScript and SvelteKit, and team development through mentoring and structured reviews.',
		'Thank you for considering my application. I would be pleased to discuss these examples in an interview.'
	],
	'br-formal': [
		'Candidato-me à vaga de Engenheiro de Software na Example Works.',
		'Na Northwind Labs, liderei a revisão do fluxo de integração de clientes. O novo fluxo reduziu em 28% o tempo necessário para os clientes obterem o primeiro resultado.',
		'Também trabalhei com serviços em TypeScript e SvelteKit e orientei três engenheiros. Gostaria de aplicar essa experiência para melhorar a experiência dos usuários da Example Works.',
		'Agradeço pela consideração e fico à disposição para uma conversa.'
	],
	'stanford-email': [
		'I am applying for the Software Engineer role at Example Works. At Northwind Labs, I led an onboarding redesign that cut time to first value by 28%.',
		'I have attached my CV. I would be happy to discuss the redesign or answer questions about my application. Thank you.'
	],
	'europass-motivation': [
		'I am applying for the Software Engineer role at Example Works because I want to continue making technical products easier to adopt.',
		'At Northwind Labs I led the redesign of a customer onboarding flow, working across design and engineering. I also maintained the TypeScript services behind the product.',
		'These responsibilities show how I turn user feedback into product changes and follow through on implementation. I would apply that combination of skills to the challenges of this role.',
		'Thank you for reviewing my application. I would welcome a discussion about where my experience could be most useful.'
	]
};

export function buildGalleryLetter(template: LetterTemplate) {
	const paragraphs = samples[template.id];
	if (!paragraphs) return null;
	return renderLetterDocument({
		template,
		lang: template.defaultLang ?? 'en',
		profile: johnDoeSampleProfile(),
		company: 'Example Works',
		paragraphs: [...paragraphs]
	});
}
