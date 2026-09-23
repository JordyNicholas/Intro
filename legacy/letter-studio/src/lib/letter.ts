export type Lang = 'en' | 'pt';
export type Emphasis = 'balanced' | 'platform' | 'trajectory';
export type Arrangement = 'open' | 'remote' | 'hybrid' | 'onsite';
export type Greeting = 'team' | 'person';
export type AddressForm = 'neutral' | 'feminine' | 'masculine';

export type LetterFields = {
	lang: Lang;
	emphasis: Emphasis;
	arrangement: Arrangement;
	greeting: Greeting;
	addressForm: AddressForm;
	company: string;
	role: string;
	recipient: string;
	whyEn: string;
	whyPt: string;
	includeFloor: boolean;
};

export type LetterDocument = {
	dateline: string;
	reference: string;
	salutation: string;
	paragraphs: string[];
	close: string;
	signature: string;
	plainText: string;
	wordCount: number;
};

export const PROFILE = {
	name: 'Alex Rivera',
	title: 'Software Engineer · Northwind Labs',
	phone: '+1 (555) 010-2040',
	phoneHref: 'tel:+15550102040',
	email: 'alex.rivera@example.com',
	emailHref: 'mailto:alex.rivera@example.com',
	location: 'Boston, MA',
	linkedinLabel: 'linkedin.com/in/example',
	linkedinHref: 'https://example.com/linkedin',
	githubLabel: 'github.com/example',
	githubHref: 'https://github.com/example'
} as const;

export const DEFAULT_FIELDS: LetterFields = {
	lang: 'en',
	emphasis: 'balanced',
	arrangement: 'open',
	greeting: 'team',
	addressForm: 'neutral',
	company: '',
	role: '',
	recipient: '',
	whyEn: '',
	whyPt: '',
	includeFloor: true
};

const STORAGE_KEY = 'intro-legacy-cover-letter-v1';

export function loadFields(): LetterFields {
	if (typeof window === 'undefined') return DEFAULT_FIELDS;
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		if (!raw) return DEFAULT_FIELDS;
		const parsed = JSON.parse(raw) as Partial<LetterFields>;
		return { ...DEFAULT_FIELDS, ...parsed };
	} catch {
		return DEFAULT_FIELDS;
	}
}

export function saveFields(fields: LetterFields) {
	window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fields));
}

export function clearFields() {
	window.localStorage.removeItem(STORAGE_KEY);
}

function clean(value: string) {
	return value.trim().replace(/\s+/g, ' ');
}

function asSentence(value: string) {
	const trimmed = clean(value);
	if (!trimmed) return '';
	return /[.!?…]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function roleLabel(role: string, lang: Lang) {
	const trimmed = clean(role);
	if (trimmed) return trimmed;
	return lang === 'en' ? 'Software Engineer' : 'Engenheiro de Software';
}

function article(phrase: string) {
	return /^[aeiou]/i.test(phrase) ? 'an' : 'a';
}

export function formatLetterDate(lang: Lang, date = new Date()) {
	return new Intl.DateTimeFormat(lang === 'pt' ? 'pt-BR' : 'en-GB', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'America/New_York'
	}).format(date);
}

function dateline(lang: Lang, date: Date) {
	return `Boston, ${formatLetterDate(lang, date)}`;
}

function reference(lang: Lang, role: string, company: string) {
	if (lang === 'pt') {
		return company ? `Ref.: ${role} — ${company}` : `Ref.: Vaga de ${role}`;
	}
	return company ? `Re: ${role} — ${company}` : `Re: ${role}`;
}

function salutation(fields: LetterFields) {
	const name = clean(fields.recipient);
	if (fields.greeting === 'team' || !name) {
		if (fields.lang === 'pt') {
			return 'Prezada equipe de seleção,';
		}
		return 'Dear Hiring Team,';
	}
	if (fields.lang === 'en') return `Dear ${name},`;
	if (fields.addressForm === 'feminine') return `Prezada ${name},`;
	if (fields.addressForm === 'masculine') return `Prezado ${name},`;
	return `Prezado(a) ${name},`;
}

function opening(
	lang: Lang,
	emphasis: Emphasis,
	role: string,
	company: string,
	includeFloor: boolean
) {
	if (lang === 'en') {
		const apply = company
			? `I am applying for the ${role} role at ${company}.`
			: `I am applying for ${article(role)} ${role} role.`;
		if (emphasis === 'trajectory') {
			return includeFloor
				? `${apply} I want to show where I learned to care about reliability, and where I have practiced it since.`
				: apply;
		}
		return `${apply} I design and operate distributed systems on AWS — TypeScript and Node.js, Lambda, API Gateway, Step Functions, and SQS — and I stay with the work that keeps them trustworthy: upgrades that do not drop traffic, data that stays encrypted, and access control that is explicit.`;
	}

	const apply = company
		? `Candidato-me à vaga de ${role} em ${company}.`
		: `Candidato-me a uma vaga de ${role}.`;
	if (emphasis === 'trajectory') {
		return includeFloor
			? `${apply} Quero mostrar onde aprendi a me importar com confiabilidade e onde tenho praticado isso desde então.`
			: apply;
	}
	return `${apply} Projeto e opero sistemas distribuídos em AWS — TypeScript e Node.js, Lambda, API Gateway, Step Functions e SQS — e fico com o trabalho que os mantém confiáveis: upgrades que não derrubam tráfego, dados que seguem criptografados e controle de acesso explícito.`;
}

function engineering(lang: Lang, emphasis: Emphasis) {
	if (lang === 'en') {
		if (emphasis === 'trajectory') {
			return 'At Northwind Labs, and earlier at Acme Cloud, the work has been distributed systems. I ran a zero-downtime upgrade of PostgreSQL on RDS Aurora, from 15.12 to 17.7, with a Blue/Green deployment. When an account concurrency limit left more than 10,000 Step Functions executions stuck, I built a recursive Lambda workflow to terminate them in bulk. I have also shipped secure data-export pipelines, a custom Lambda authorizer, ETL from legacy JSON in S3, WebSocket services, and SRE alerting. The daily stack is TypeScript and Node.js on AWS serverless, with PostgreSQL, DynamoDB, and infrastructure as code.';
		}
		if (emphasis === 'platform') {
			return 'For the past two years, at Northwind Labs and earlier at Acme Cloud, that has been the work. I planned and ran a major-version upgrade of PostgreSQL on RDS Aurora, from 15.12 to 17.7, with a Blue/Green deployment and no downtime. When an account concurrency limit left more than 10,000 Step Functions executions stuck, I built a recursive Lambda workflow to terminate them in bulk. I have shipped ETL from legacy JSON in S3, migration APIs, real-time WebSocket services, and SRE alerting for Lambda and Step Functions. This year I added an export pipeline for encrypted sensitive data, with a controlled Python decryption step; a custom Lambda authorizer for third-party access; multi-step workflows that check enterprise credentials; and end-to-end care of build artifacts in a private package registry, from mapping through publishing.';
		}
		return 'For the past two years, at Northwind Labs and earlier at Acme Cloud, that has been the work. I planned and ran a major-version upgrade of PostgreSQL on RDS Aurora, from 15.12 to 17.7, with a Blue/Green deployment and no downtime. When an account concurrency limit left more than 10,000 Step Functions executions stuck, I built a recursive Lambda workflow to terminate them in bulk. I also shipped ETL that mapped legacy JSON in S3 into current system definitions, APIs for those migrations, real-time WebSocket services, and SRE alerting for Lambda and Step Functions. This year I added an export pipeline for encrypted sensitive data, with a controlled Python decryption step, a custom Lambda authorizer for third-party integrations, and end-to-end care of build artifacts in a private package registry.';
	}

	if (emphasis === 'trajectory') {
		return 'Na Northwind Labs, e antes na Acme Cloud, o trabalho tem sido sistemas distribuídos. Executei um upgrade do PostgreSQL no RDS Aurora, da 15.12 para a 17.7, com Blue/Green e sem interromper o serviço. Quando um limite de concorrência da conta deixou mais de 10 mil execuções do Step Functions travadas, construí um fluxo recursivo em Lambda para encerrá-las em lote. Também entreguei pipelines seguros de exportação de dados, um Lambda Authorizer, ETL a partir de JSON legado no S3, serviços com WebSocket e alertas de SRE. O dia a dia é TypeScript e Node.js em AWS serverless, com PostgreSQL, DynamoDB e infraestrutura como código.';
	}
	if (emphasis === 'platform') {
		return 'Nos últimos dois anos, na Northwind Labs e antes na Acme Cloud, esse tem sido o trabalho. Planejei e executei o upgrade de versão major do PostgreSQL no RDS Aurora, da 15.12 para a 17.7, com Blue/Green e sem interromper o serviço. Quando um limite de concorrência da conta deixou mais de 10 mil execuções do Step Functions travadas, construí um fluxo recursivo em Lambda para encerrá-las em lote. Entreguei ETL a partir de JSON legado no S3, APIs dessas migrações, serviços com WebSocket em tempo real e alertas de SRE para Lambda e Step Functions. Neste ano, montei um pipeline de exportação de dados sensíveis criptografados, com uma etapa controlada de decriptação em Python; um Lambda Authorizer para acesso de terceiros; fluxos de várias etapas para checagem de credenciais empresariais; e o ciclo de vida dos artefatos em um registro privado de pacotes, do mapeamento à publicação.';
	}
	return 'Nos últimos dois anos, na Northwind Labs e antes na Acme Cloud, esse tem sido o trabalho. Planejei e executei o upgrade de versão major do PostgreSQL no RDS Aurora, da 15.12 para a 17.7, com Blue/Green e sem interromper o serviço. Quando um limite de concorrência da conta deixou mais de 10 mil execuções do Step Functions travadas, construí um fluxo recursivo em Lambda para encerrá-las em lote. Também entreguei ETL que mapeou JSON legado no S3 para as definições atuais dos sistemas, APIs dessas migrações, serviços com WebSocket em tempo real e alertas de SRE para Lambda e Step Functions. Neste ano, montei um pipeline de exportação de dados sensíveis criptografados, com uma etapa controlada de decriptação em Python, um Lambda Authorizer para integrações de terceiros e o cuidado de ponta a ponta com os artefatos de build em um registro privado de pacotes.';
}

function origin(lang: Lang, emphasis: Emphasis, includeFloor: boolean) {
	if (lang === 'en') {
		if (includeFloor && emphasis === 'trajectory') {
			return 'Before cloud engineering I worked on an operations floor at a regional manufacturing site in New England. I led a small continuous-improvement crew that cut scrap on a finishing line, and as an internal advocate I helped pilot projects move across departments. What I kept from that is simple: a change counts when the people who run the system can trust it. I write and speak English at C1 and use it daily with distributed engineering teams.';
		}
		if (includeFloor) {
			return 'I did not start in a cloud console. Before software I worked on an operations floor at a regional manufacturing site, led a continuous-improvement crew on a finishing line, and helped pilot projects cross departments. Reliability, for me, is a practice you keep with other people. I write and speak English at C1 and use it with distributed engineering teams.';
		}
		if (emphasis === 'trajectory') {
			return 'Before software I helped carry process-improvement projects across departments on an operations floor. Earlier I tutored beginner English, which is part of why I now write and speak it at C1 and use it with distributed engineering teams.';
		}
		return 'Before this engineering work I helped an improvement culture take hold across an operations floor. I write and speak English at C1 and use it with distributed engineering teams.';
	}

	if (includeFloor && emphasis === 'trajectory') {
		return 'Antes da engenharia em nuvem, trabalhei no chão de operações de uma planta regional na Nova Inglaterra. Liderei um pequeno time de melhoria contínua que reduziu desperdício numa linha de acabamento e, como advogado interno, ajudei projetos-piloto a atravessar departamentos. O que ficou disso é simples: uma mudança só conta quando as pessoas que operam o sistema podem confiar nela. Escrevo e falo inglês em nível C1 e uso o idioma no dia a dia com times de engenharia distribuídos.';
	}
	if (includeFloor) {
		return 'Não comecei num console de nuvem. Antes do software, trabalhei no chão de operações de uma planta regional, liderei um time de melhoria contínua numa linha de acabamento e ajudei projetos-piloto a atravessar departamentos. Para mim, confiabilidade é uma prática que se sustenta com outras pessoas. Escrevo e falo inglês em nível C1 e uso o idioma com times de engenharia distribuídos.';
	}
	if (emphasis === 'trajectory') {
		return 'Antes do software, ajudei a levar projetos de melhoria de processo entre departamentos no chão de operações. Antes disso dei aula de inglês para iniciantes, parte do motivo pelo qual hoje escrevo e falo o idioma em nível C1 e o uso com times de engenharia distribuídos.';
	}
	return 'Antes deste trabalho de engenharia, ajudei uma cultura de melhoria a se firmar no chão de operações. Escrevo e falo inglês em nível C1 e uso o idioma com times de engenharia distribuídos.';
}

function credentials(lang: Lang, company: string, why: string) {
	const note = asSentence(why);
	if (lang === 'en') {
		const creds =
			'I hold a bachelor’s degree in Computer Engineering from Example University, a postgraduate certificate in Software Engineering from Example University Online, and the AWS Certified Cloud Practitioner certification. In 2025 I completed a Coursera path from generative-AI foundations through agentic systems.';
		const mix = company
			? `I want that mix — careful operations, direct writing, and systems that stay up — at ${company}.`
			: 'I want that mix — careful operations, direct writing, and systems that stay up — on the next team I join.';
		return [creds, note, mix].filter(Boolean).join(' ');
	}
	const creds =
		'Sou bacharel em Engenharia da Computação pela Example University, com pós-graduação em Engenharia de Software pela Example University Online e AWS Certified Cloud Practitioner. Em 2025 concluí na Coursera uma trilha que vai dos fundamentos de IA generativa até sistemas agênticos.';
	const mix = company
		? `Quero essa combinação — operação cuidadosa, escrita direta e sistemas que permanecem no ar — em ${company}.`
		: 'Quero essa combinação — operação cuidadosa, escrita direta e sistemas que permanecem no ar — no próximo time em que eu entrar.';
	return [creds, note, mix].filter(Boolean).join(' ');
}

function availability(lang: Lang, arrangement: Arrangement) {
	if (lang === 'en') {
		if (arrangement === 'remote') {
			return 'I live in Boston, MA, and I can work remotely from here. I would be glad to talk.';
		}
		if (arrangement === 'hybrid') {
			return 'I live in Boston, MA. I already work with distributed teams and I can discuss a hybrid arrangement. I would be glad to talk.';
		}
		if (arrangement === 'onsite') {
			return 'I live in Boston, MA, and I am happy to discuss an on-site arrangement.';
		}
		return 'I live in Boston, MA, and I am open to the working arrangement this role requires. I would be glad to talk.';
	}
	if (arrangement === 'remote') {
		return 'Moro em Boston, MA, e consigo trabalhar de forma remota daqui. Fico à disposição para conversar.';
	}
	if (arrangement === 'hybrid') {
		return 'Moro em Boston, MA. Já trabalho com times distribuídos e converso sobre um regime híbrido. Fico à disposição para conversar.';
	}
	if (arrangement === 'onsite') {
		return 'Moro em Boston, MA, e converso com prazer sobre um regime presencial.';
	}
	return 'Moro em Boston, MA, e estou aberto ao regime de trabalho que a vaga exigir. Fico à disposição para conversar.';
}

function countWords(parts: string[]) {
	return parts.join(' ').trim().split(/\s+/).filter(Boolean).length;
}

export function buildLetter(fields: LetterFields, date = new Date()): LetterDocument {
	const lang = fields.lang;
	const company = clean(fields.company);
	const role = roleLabel(fields.role, lang);
	const paragraphs = [
		opening(lang, fields.emphasis, role, company, fields.includeFloor),
		...(fields.emphasis === 'trajectory'
			? [origin(lang, fields.emphasis, fields.includeFloor), engineering(lang, fields.emphasis)]
			: [engineering(lang, fields.emphasis), origin(lang, fields.emphasis, fields.includeFloor)]),
		credentials(lang, company, lang === 'en' ? fields.whyEn : fields.whyPt),
		availability(lang, fields.arrangement)
	];
	const close = lang === 'en' ? 'Sincerely,' : 'Atenciosamente,';
	const line = dateline(lang, date);
	const ref = reference(lang, role, company);
	const hello = salutation(fields);
	const signature = PROFILE.name;
	const plainText = [
		PROFILE.name,
		PROFILE.title,
		`${PROFILE.phone} · ${PROFILE.email}`,
		`${PROFILE.location} · ${PROFILE.linkedinLabel} · ${PROFILE.githubLabel}`,
		'',
		line,
		ref,
		'',
		hello,
		'',
		...paragraphs.flatMap((paragraph) => [paragraph, '']),
		close,
		signature
	].join('\n');

	return {
		dateline: line,
		reference: ref,
		salutation: hello,
		paragraphs,
		close,
		signature,
		plainText,
		wordCount: countWords([hello, ...paragraphs, close, signature])
	};
}
