# Política de segurança

Intro é um **projeto pessoal**. Esta política descreve o que dá para cumprir hoje, sem prometer o que um mantenedor sozinho não garante.

Relatos devem ser **privados**. Não abra issue pública com detalhes.

## Escopo

Conta como vulnerabilidade, neste código:

- **vazamento de perfil ou CV** — o app guarda currículo em `localStorage` (e, se configurado, no espelho libSQL)
- **exposição de chave de API** — browser em `sessionStorage`; desktop no keychain (comandos Tauri)
- **XSS no editor (TipTap)** — o editor carrega HTML gerado/editado; **parsers de DOCX/PDF** na importação do perfil (`mammoth` / `unpdf`)
- **SSRF na busca de vaga** — ingestão de URL de vaga, pesquisa da empresa e ingestão de perfil por URL fazem `fetch` no servidor

Não é vulnerabilidade para este canal: bugs comuns, falhas de UX, nem saída imprecisa de IA. Use Issues para isso.

## Versões suportadas

Só a branch `main` e a última release. O restante não recebe correção.

## Como reportar

Enquanto este repositório for **privado**, o Private vulnerability reporting do GitHub não está disponível. O canal é contato privado com o mantenedor pelo perfil ([@JordyNicholas](https://github.com/JordyNicholas)). Sem e-mail, sem telefone.

Quando o repositório for **publicado** e o Private vulnerability reporting estiver **ativo**, o canal passa a ser **GitHub Security Advisories** (Security → Advisories → Report a vulnerability).

Inclua passos para reproduzir, versão/commit ou ambiente (navegador / desktop) e o impacto. Não inclua dados pessoais reais no relato — use personas sintéticas.

## Prazos

Resposta em até 7 dias, melhor esforço. Não há SLA de correção.

## Divulgação coordenada

Não divulgue o problema antes da correção ou de 90 dias, o que ocorrer primeiro. Crédito no aviso é opcional: diga se quer ser nomeado ou não.

## Privacidade

O Intro processa dados pessoais de currículo. Relatos de vazamento de PII têm prioridade.

## Pesquisa de boa-fé

Teste no seu próprio ambiente. Não acesse, altere nem divulgue dados de terceiros.

## Quando o repositório for público

Ativar o Private vulnerability reporting nas configurações do GitHub e atualizar este texto para o canal Advisories.
