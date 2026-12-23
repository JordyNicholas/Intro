/** Do not use the historical fallback-view messages when no draft was accepted. */
export function draftFailureMessage(code: unknown, lang: 'en' | 'pt'): string {
	const en: Record<string, string> = {
		timeout: 'The AI took too long. Try again.',
		unauthorized: 'The AI provider rejected the credentials. Verify the connection.',
		rate_limited: 'The AI provider rate limit was reached. Try again later.',
		model_not_found: 'The configured AI model was not found. Choose another model.',
		unreachable: 'The AI provider could not be reached. Verify the connection.',
		cli_workspace_trust: 'Verify the CLI provider workspace trust before trying again.',
		schema_invalid: 'The AI response was not usable. Try again.',
		aborted: 'Generation was cancelled.'
	};
	const pt: Record<string, string> = {
		timeout: 'A IA demorou demais. Tente novamente.',
		unauthorized: 'O provedor de IA rejeitou as credenciais. Verifique a conexão.',
		rate_limited: 'O limite de requisições do provedor de IA foi atingido. Tente mais tarde.',
		model_not_found: 'O modelo de IA configurado não foi encontrado. Escolha outro modelo.',
		unreachable: 'Não foi possível acessar o provedor de IA. Verifique a conexão.',
		cli_workspace_trust: 'Verifique a confiança no workspace do provedor CLI e tente novamente.',
		schema_invalid: 'A resposta da IA não foi utilizável. Tente novamente.',
		aborted: 'A geração foi cancelada.'
	};
	const messages = lang === 'pt' ? pt : en;
	const reason =
		typeof code === 'string' && Object.hasOwn(messages, code) ? messages[code] : undefined;
	return lang === 'pt'
		? `${reason ?? 'A IA não produziu um rascunho aceito.'} Seu rascunho foi preservado.`
		: `${reason ?? 'AI did not produce an accepted draft.'} Your saved draft was preserved.`;
}
