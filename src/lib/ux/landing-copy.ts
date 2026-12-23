import type { ApplicationLang } from '$lib/domain/application';

const EN = {
	title: 'Intro — role-fit introductions',
	primary: 'Primary',
	open: 'Open studio',
	settings: 'AI settings',
	change: 'Change AI settings',
	configure: 'Configure AI',
	manual: 'Manual comparison',
	how: 'See how it works',
	headline: 'Turn one profile into role-fit introductions.',
	lead: 'Connect your chosen AI provider to tailor a CV and cover letter to a job. Open the studio to import, review, edit and export saved work without AI.',
	saved: 'your connection is saved in this browser.',
	sample: {
		label: 'Sample CV · Fictional profile',
		role: 'Software engineer',
		experience: 'Experience',
		entry: 'Software engineer · Northline Labs',
		work: 'Built and maintained internal tools for a customer support team.',
		skills: 'Skills'
	},
	howTitle: 'How it works',
	howLead:
		'Reuse one profile for many applications. New AI-tailored drafts require a working connection; saved documents remain available offline.',
	steps: [
		{
			title: 'Import profile',
			body: 'Import a PDF or DOCX, use a profile URL, or paste text. You can edit the result.'
		},
		{
			title: 'Pick a model',
			body: 'Choose a curated template, start from blank, or upload a model as structure inspiration.'
		},
		{
			title: 'Target the job',
			body: 'Paste a job URL or description. Review company facts before they enter the draft.'
		},
		{
			title: 'Edit & export',
			body: 'Generate a CV, cover letter, or both. Edit in Intro, then download DOCX or PDF.'
		}
	]
};

const PT: typeof EN = {
	title: 'Intro — candidaturas para cada vaga',
	primary: 'Navegação principal',
	open: 'Abrir estúdio',
	settings: 'Configurações de IA',
	change: 'Alterar configurações de IA',
	configure: 'Configurar IA',
	manual: 'Comparação manual',
	how: 'Veja como funciona',
	headline: 'Use um só perfil para montar candidaturas para cada vaga.',
	lead: 'Conecte o provedor de IA de sua escolha para adaptar o currículo e a carta à vaga. Abra o estúdio para importar, revisar, editar e exportar o trabalho salvo sem IA.',
	saved: 'sua conexão está salva neste navegador.',
	sample: {
		label: 'Exemplo de currículo · Perfil fictício',
		role: 'Engenharia de software',
		experience: 'Experiência',
		entry: 'Engenharia de software · Northline Labs',
		work: 'Desenvolveu e manteve ferramentas internas para uma equipe de suporte.',
		skills: 'Competências'
	},
	howTitle: 'Como funciona',
	howLead:
		'Reutilize um perfil em várias candidaturas. Novos rascunhos adaptados pela IA exigem uma conexão funcional; os documentos salvos continuam disponíveis sem IA.',
	steps: [
		{
			title: 'Importe seu perfil',
			body: 'Importe um PDF ou DOCX, use a URL do perfil ou cole o texto. Você pode editar o resultado.'
		},
		{
			title: 'Escolha um modelo',
			body: 'Escolha um modelo da coleção, comece em branco ou envie um exemplo de estrutura.'
		},
		{
			title: 'Escolha a vaga',
			body: 'Cole a URL ou a descrição da vaga. Revise os fatos sobre a empresa antes de usá-los no rascunho.'
		},
		{
			title: 'Edite e exporte',
			body: 'Gere um currículo, uma carta de apresentação ou os dois. Edite no Intro e baixe em DOCX ou PDF.'
		}
	]
};

export function landingCopy(lang: ApplicationLang) {
	return lang === 'pt' ? PT : EN;
}
