# Reavaliação: JobSpec / job-fit após o schema `INSTRUCTION.md`

**Status:** só plano — **não implementar** neste artefato.  
**Base:** `main` em `5a4cd0b` (merge do [PR #65](https://github.com/JordyNicholas/Intro/pull/65), _template-instruction-schema_).  
**Língua:** pt-BR.  
**Regra:** não inventar fatos de carreira; não alterar `templates/SCHEMA.md` neste track.

---

## 0. Plano antigo (o que estava em hold)

Não há um doc de JobSpec no repositório. O hold está explícito em `templates/SCHEMA.md`, `templates/README.md` e `docs/ROADMAP.md`: _JobSpec / extra grounding / fallback remains on hold_. O diagnóstico de qualidade anterior (agora desbloqueado) tinha três faixas:

1. **JobSpec mínimo no tailor** — stopwords PT, `mustHave[]`, excerpt da vaga no prompt.
2. **Grounding** que aceita linguagem da JD e **não descarta experiência em silêncio**.
3. **Fallback útil + defaults** (Manual first-class; wizard letter-only; `harvard-college` / `harvard-mcs`).

Este texto reavalia essas três faixas contra o `main` **depois** do contrato Markdown.

---

## 1. O que mudou e afeta o plano antigo

### 1.1 O que o PR #65 entregou (e o que deliberadamente não tocou)

Contrato travado em `templates/{cv|letter}/<id>/v1/INSTRUCTION.md`. Loader fino:

| Campo no prompt       | Origem                                                                              |
| --------------------- | ----------------------------------------------------------------------------------- |
| `templateInstruction` | corpo Markdown (5 H2s: Voice / CV layout / Cover-letter layout / Exemplars / Rules) |
| `templateGuidance`    | bullets de `## Rules`; senão `guidance[]` do TS                                     |

`resolveInstruction` alimenta **`tailor_cv`**, **`tailor_letter`** e **`revise_in_place`**. Cap do corpo: ~2500 tokens / 10 000 caracteres. Blank / uploaded / `stanford-email` continuam sem arquivo.

O PR #65 **não** mudou JobTarget, extract de keywords, allowlist, `textLooksGrounded`, builders determinísticos, wizard defaults, nem Manual. O hold foi honrado.

### 1.2 Separação de responsabilidades (nova, e deve ficar)

Depois do #65 há dois eixos distintos no generate:

- **Como escrever** — voz, densidade, ordem editorial, exemplares anônimos → `templateInstruction` / `## Rules`.
- **Para qual vaga** — título, requisitos, vocabulário da JD, overlap com o perfil → ainda **não existe** como objeto; o tailor só vê `relationship.jobKeywords` (+ título/empresa + briefing).

Misturar JobSpec dentro de `INSTRUCTION.md` seria um regresso: o schema está locked, e a JD é por candidatura, não por modelo.

### 1.3 Orçamento de tokens (novo constrangimento)

O user JSON do tailor agora carrega o contrato Markdown **inteiro** (dezenas de linhas) **além** de `draftSections` / `draftParagraphs`, allowlist, briefing e `templateGuidance`. O excerpt da vaga do plano antigo **ainda faz sentido**, mas tem de ser **curto e derivado**, não `rawText` completo (ingest já corta extract em 20 000 chars; isso não cabe de novo no tailor).

### 1.4 O que o #65 _não_ resolveu (os buracos do diagnóstico continuam)

Confirmado no código atual:

- Tailor/revise **não** recebem `job.rawText`.
- Allowlist **não** inclui o texto da vaga — só `companyName`, `jobTitle`, `location`, `keywords[]`, perfil e fatos aprovados (+ summary/themes do briefing).
- `keywords[]` ainda vem de frequência com stop list **mais pobre** que o `THEME_STOP` do briefing, **sem** `foldToken` de acentos.
- Grounding do CV **filtra seções** que falham `textLooksGrounded` e monta o HTML só com as que passam — experiência pode sumir sem o usuário ver o motivo além do notice genérico de fallback (e só quando _todas_ as seções caem; se _algumas_ passam, as outras somem em silêncio).
- Manual / determinístico continua independente de `templateInstruction` (usa chrome + `guidance[]` estrutural no TS, não o MD).

---

## 2. Fluxo atual (evidência)

### 2.1 JobTarget → tailor

`JobTarget` (`src/lib/domain/application.ts`): `source`, `url?`, `rawText`, `companyName?`, `jobTitle?`, `location?`, `keywords[]`.

Ingest:

1. `extractJobFromText` (`src/lib/job/extract.ts`) preenche metadados + `keywords` (top 12 por frequência; `STOP` EN+PT curto; tokens `length > 2`; regex `[^a-z0-9+#.\s-]` **parte palavras acentuadas**).
2. Assist opcional: `extractJobWithLlm` só aceita keywords/campos que aparecem no `rawText` (`grounded()` por substring ou tokens ASCII `length >= 4`).

Generate (`src/lib/cv/tailor.ts`, `src/lib/letter/tailor.ts`, `src/lib/ai/revise.ts`):

```text
relationship = { candidateName, candidateHeadline, jobTitle, companyName, jobKeywords }
+ companyBriefing
+ allowlist (perfil + job fields/keywords + fatos aprovados + briefing)
+ templateInstruction / templateGuidance     ← novo no #65
+ draftSections | draftParagraphs | selectedText
```

**Não há** `mustHave`, **não há** excerpt, **não há** `rawText` no prompt de tailor/revise.

CV determinístico: `emphasizeProfileForJob` só reordena bullets/skills por overlap com `job.keywords` — lixo de keyword = ênfase lixo.

### 2.2 Keywords PT hoje (reprodução do algoritmo de `extractKeywords`)

Vaga curta de backend júnior (Java, Spring, REST, SQL, Kafka, Kubernetes). Top-12 atual:

| Token                                                         | Por quê entra                                                                         |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `com` (4)                                                     | stop de função; **não** está no `STOP` de keywords (está no `THEME_STOP` do briefing) |
| `ncia` (3) / `experi` (2)                                     | `experiência` → `"experi ncia"` — sem NFD                                             |
| `backend` (2)                                                 | útil                                                                                  |
| `sobre`, `vaga`, `empresa`, `open`, `nior` (`júnior` partido) | ruído / chrome da JD                                                                  |

Java, Spring, SQL, REST, Kafka, Kubernetes **nem entram** no top-12. O LLM de tailor é instruído a “emphasize … job keywords” com uma lista que não é a vaga.

O briefing (`src/lib/job/brief-company.ts`) **já** faz `foldToken` + `THEME_STOP` rico. Keywords da vaga ficaram para trás no #51 (Cielo / temas PT) e não foram alinhadas.

### 2.3 Grounding vs linguagem da JD

`textLooksGrounded` (`src/lib/ai/allowlist.ts`):

- Tokenização `[^a-z0-9+#.]+` — de novo sem fold PT.
- Frase da allowlist **ou** ≥35% dos tokens do texto aparecem no blob da allowlist (prosa >100 chars).
- Allowlist vazia → permissivo.

Efeito prático: um tailor _bom_ (reformula bullets do perfil com termos da JD: “Open Finance”, “Spring Boot”, “integrações”) **falha grounding**, porque esses termos não estão na allowlist a menos que já existam no perfil ou em `keywords[]` (que, em PT, costumam ser `com` / `ncia`).

Dois modos de perda:

| Caminho              | O que acontece                                                                                                                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CV `tailorCv`        | `sections.filter(textLooksGrounded)` → seções de experiência reescritas com vocabulário da vaga **somem**; as que passam (header/skills genéricos) podem bastar para `length >= 1` e o HTML LLM segue **sem** o bloco de experiência. |
| Carta `tailorLetter` | parágrafos ungrounded saem; se restam `< min`, **fallback total** para o builder determinístico.                                                                                                                                      |
| Revise               | texto original é mantido (`unchanged`) — honesto, mas o rewrite “que usa a linguagem da vaga” é o que o grounding mata.                                                                                                               |

**Não** misturar isso com o filtro _editorial_ da carta determinística (`isThirdPersonBullet` / summary em 3ª pessoa). Esse filtro do #51 é intencional (evitar parede de CV na carta). O diagnóstico (2) é o **grounding do LLM** e o **drop de seções do CV**, não reabrir “colar o currículo na carta”.

Risco se alguém “consertar” grounding jogando `rawText` na **mesma** allowlist de fatos: o modelo pode citar requisitos da vaga como se fossem experiência do candidato. Precisa haver **dois conjuntos**.

### 2.4 Fallback Manual e defaults

| Superfície                         | Hoje                                                                                                                                                       |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sem provider / Manual              | `via: 'deterministic'`, `fallbackReason: 'no_provider'`; carta/CV builders TS; **não** lêem `INSTRUCTION.md`.                                              |
| LLM incompleto / ungrounded / erro | mesmo builder; notice em `tailorFallbackNotice`.                                                                                                           |
| Wizard `outputs`                   | default `['letter']` (`emptyWizardDraft`, `createApplication`, `/app/applications/new`).                                                                   |
| CV default                         | `harvard-college` (`loadPreferredTemplateId`).                                                                                                             |
| Carta default                      | `harvard-mcs`.                                                                                                                                             |
| Lang do wizard                     | estado inicial `'en'`; no `onMount` sem draft, `suggestLangFromModels` (modelo PT vence; senão lang do studio). Com draft persistido, lang do draft ganha. |
| Manual first-class                 | produto travado (wizard AI, e2e, HOWTO).                                                                                                                   |

O fallback **é honesto** (notice + draft determinístico). Não é **útil em job-fit**: a ênfase do CV depende das mesmas keywords ruins; a carta determinística prova 1–2 bullets (e descarta 3ª pessoa) **sem** `mustHave` da vaga.

`templateInstruction` **não** melhora Manual. Só o caminho LLM ready consome o MD.

---

## 3. O que ainda vale vs o que revisar / dropar / reordenar

### Ainda vale (não dropar)

| Item do plano antigo                                    | Por quê                                                                                |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| JobSpec **mínimo** no tailor (não um pipeline RAG)      | O buraco é o contexto da vaga no passo de generate, não falta de modelo institucional. |
| Stopwords PT + fold de acentos nas **keywords da vaga** | Evidência directa; briefing já mostrou o padrão certo.                                 |
| `mustHave[]`                                            | Requisitos/Desejável nunca são extraídos; frequência não os substitui.                 |
| Excerpt curto no prompt                                 | `jobKeywords` sozinho é insuficiente e, em PT, enganoso.                               |
| Grounding que aceita **vocabulário** da JD              | Sem isso, tailor alinhado à vaga é punido.                                             |
| Não descartar experiência em silêncio no CV             | Filtro por seção em `tailorCv` continua.                                               |
| Manual continua first-class                             | Não tornar LLM obrigatório.                                                            |
| Não inventar fatos / não copiar samples Harvard         | #65 reforça isso nos exemplares; JobSpec não pode virar segunda allowlist de _claims_. |

### Revisar (o #65 muda o desenho, não a necessidade)

| Item antigo                                                 | Ajuste                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| “JobSpec no tailor” como lista solta no user JSON           | Passar **ao lado** de `templateInstruction`, com nomes estáveis (`jobSpec.mustHave`, `jobSpec.excerpt`, `jobSpec.keywords`). Não duplicar regras de voz/layout.                                                                                                                  |
| Excerpt “da vaga” sem tamanho                               | Cap duro (~800–1200 chars, `clipAtWord`). O MD do modelo já come orçamento.                                                                                                                                                                                                      |
| Grounding = “liberalizar `textLooksGrounded`”               | **Não.** Separar _claim-allowlist_ (perfil + fatos aprovados + briefing) de _vocab-allowlist_ (keywords limpas + mustHave + tokens do excerpt). Vocab pode aparecer na prosa; **não** autoriza empregadores, datas, métricas, diplomas novos.                                    |
| “Fallback útil” = só copy do notice                         | Notices já existem. Útil = determinístico **também** usar JobSpec (`emphasizeProfileForJob` com mustHave/keywords limpos).                                                                                                                                                       |
| Defaults harvard + letter-only como “bug único” com JobSpec | São produto (spine: cv \| letter \| both). Só mexer defaults se o owner quiser; **não** no primeiro PR de JobSpec. Letter-only + Harvard EN continua coerente com studio lang `en`. Quando lang/studio é `pt` e ainda não há preferred template, sugerir BR é fatia **à parte**. |
| Persistir `JobSpec` em `Application`                        | Primeiro PR: **derivar** na hora do extract/tailor a partir de `JobTarget.rawText`. `keywords[]` no JobTarget pode ser _atualizado_ na extração (já persiste). `mustHave`/`excerpt` não precisam de coluna nova ainda.                                                           |

### Dropar / não fazer

| Item                                                                  | Motivo                                                   |
| --------------------------------------------------------------------- | -------------------------------------------------------- |
| Escrever requisitos da vaga em `INSTRUCTION.md`                       | Schema locked; JD ≠ modelo.                              |
| Novo H2 no contrato Markdown                                          | Fora de escopo do schema; #65 listou JobSpec como OOS.   |
| Passar `rawText` inteiro ao LLM de tailor                             | Estoura token; chrome de página (LinkedIn) polui.        |
| Relajar allowlist única com o posting                                 | Alucinação de “eu tenho o requisito X”.                  |
| Reabrir parede de bullets 3ª pessoa na carta                          | Já corrigido no #51; é higiene de _letter_, não JobSpec. |
| Pixel-perfect / clones / fatos de carreira de PDFs                    | Skip permanente.                                         |
| Esperar batch 2 de templates (Princeton, Cambridge, `stanford-email`) | Não bloqueia JobSpec.                                    |

### Reordenar

O pacote antigo era 1 → 2 → 3 em paralelo “quando desbloquear”. Depois do #65 a ordem fica **mais** rígida, não menos:

```text
Slice A  JobSpec mínimo (extract + prompt)     S
    ↓  (define o vocabulário da JD)
Slice B  Grounding claim vs vocab + no-drop    M
    ↓  (Manual também ganha ênfase)
Slice C  Defaults wizard (opcional)            S
```

**Não** começar por grounding: sem fonte limitada de termos da JD, “aceitar linguagem da vaga” vira allowlist do posting inteiro.  
**Não** começar por defaults: letter-only/Harvard não é o que faz o generate errar o overlap.  
**Não** começar por mais `INSTRUCTION.md`: o contrato de modelo já está no prompt; falta a vaga.

---

## 4. Fatias recomendadas (esforço S/M/L) e dependência de `templateInstruction`

### Slice A — JobSpec mínimo (S) — **próximo PR**

**O quê**

- Função pura `buildJobSpec(job: JobTarget): JobSpec` (application layer, sem SvelteKit), usada em:
  - `extractJobFromText` (para gravar `keywords` melhores no JobTarget);
  - `tailorCv` / `tailorLetter` / `reviseInPlace` (contexto do prompt);
  - `emphasizeProfileForJob` (overlap com keywords **e** mustHave).
- Shape mínimo (não persistir o objeto ainda):

```ts
type JobSpec = {
	keywords: string[]; // limpos, folded, top ~12
	mustHave: string[]; // 4–8 frases/tokens de Requisitos / Requirements / Desejável
	excerpt: string; // clipAtWord(rawText útil, ~1000)
};
```

- Alinhar stop list da vaga ao espírito do `THEME_STOP` + stops de chrome de JD (`sobre`, `vaga`, `requisitos`, `responsabilidades`, `desejavel`, `conhecimentos`, `formacao`, `equipe`, `atuamos`, …) **depois** de `foldToken`.
- `mustHave`: linhas sob headings `Requisitos` / `Requirements` / `Você precisa` / `Must have` / `Desejável` / `Nice to have`; senão, bullets curtos da vaga que parecem skill (não parágrafos “somos uma empresa…”).
- Excerpt: primeiro bloco útil da vaga (pula chrome JS/LinkedIn já filtrado no extract); **nunca** inventar requisitos.
- Prompts: `buildContext` de `tailor_cv`, `tailor_letter`, `revise_in_place` ganha `jobSpec` **junto** de `templateInstruction`. Uma linha de instrução: _use jobSpec para overlap; templateInstruction para voz/layout; nunca trate mustHave como fato do candidato_.
- Testes unitários com **vaga anônima** PT (Open Finance / backend) e EN: keywords não são `com`/`ncia`; Java/Spring (ou equivalentes do fixture) entram; excerpt não inclui “this button”; `templateInstruction` continua presente nos testes do #65.

**Dependência de `templateInstruction`:** só convivência no JSON. Não editar os MD. Se o user JSON crescer demais, **encurtar o excerpt**, não o contrato.

**Não nesta fatia:** mudar `textLooksGrounded`; mudar wizard defaults; novos campos em `ApplicationSchema`.

### Slice B — Grounding claim vs vocab + no-drop (M)

**Depende de A** (precisa de `jobSpec` como fonte do vocab).

- `claimAllowlist` = perfil + fatos aprovados + briefing (como hoje, **sem** exigir que a prosa ignore a vaga).
- `vocabAllowlist` = `jobSpec.keywords` + `mustHave` + tokens significativos do excerpt.
- `textLooksGrounded` (ou sucessor): tokens de vocab **contam para overlap de linguagem**; claims novos (números de ano, empregadores, métricas) ainda exigem hit na claim-allowlist.
- CV: **não** montar HTML só com seções LLM que passaram. Se `experience` (ou outra seção presente no draft) falhar o check, **cair na seção determinística daquela id**, não omitir. Fallback total só se header/seções mínimas falharem todas.
- Carta: ungrounded → fallback do parágrafo para o determinístico daquele slot, não necessariamente a carta inteira (se `min` ainda der).
- Fold PT na tokenização de grounding (paridade com briefing).
- Testes: prosa “implementei integrações em Spring Boot” com Spring só na JD + “implementei integrações” no perfil → **aceita**; “liderei a colônia em Marte em 2019” → **rejeita**; CV com 2 jobs no perfil não pode sair com 0 blocos de experience após um tailor mockado que reescreveu com termos da JD.

**Dependência de `templateInstruction`:** exemplares do MD usam placeholders (`[role]`, `[metric from allowlist]`). Não os copiar para allowlist. Grounding continua a validar o **output**, não o contrato.

### Slice C — Fallback útil + defaults (S, opcional / depois)

- Com A, Manual já fica mais útil (ênfase). C é polimento de produto:
  - Se studio lang / `Application.lang` é `pt` e o user **ainda não** escolheu template, sugerir `br-estrategico` + `br-formal` em vez de Harvard. **Não** sobrescrever preferred gravado.
  - Letter-only: **manter** como default de produto salvo o owner pedir `both`. Documentar na HOWTO que CV é opt-in.
  - Notice de fallback: se `via === deterministic` **e** JobSpec tem mustHave, o draft determinístico já deve refletir isso (consequência de A, não de copy nova).
- Não precisa esperar B, mas **não** é o melhor primeiro PR.

### Fora destas fatias

Próximo batch de `INSTRUCTION.md` (Princeton / Cambridge / `stanford-email` / Oxford–Yale ricos) continua **paralelo e source-gated**. Não bloqueia nem é bloqueado por JobSpec.

---

## 5. Go / no-go

**Go: JobSpec-first (Slice A) ainda é a próxima implementação certa.**

Motivos, depois do #65:

1. O contrato de modelo **já está** no tailor; o de **vaga** não. São eixos ortogonais.
2. Os três sintomas do diagnóstico (keywords PT, grounding hostil à JD, Manual sem overlap) compartilham a **mesma causa raiz**: não há um JobSpec derivado do `rawText`. Grounding e defaults sem isso ou chutam largo ou não mudam o generate.
3. A fatia A é pequena, testável sem LLM real, não mexe no schema Markdown, e desbloqueia B com uma API estável.
4. Implementar grounding agora, com `keywords = ['com','ncia']`, só amplia o buraco (ou liberaliza demais).

**No-go** apenas se o owner quiser explicitamente (a) mais modelos MD, ou (b) só defaults de wizard, **antes** de job-fit. Tecnicamente isso não fecha o diagnóstico.

---

## 6. Critérios de sucesso do primeiro PR (Slice A), se go

Escopo: **só** JobSpec mínimo + fios de prompt/ênfase. Sem rewrite de grounding. Sem defaults de wizard. Sem novos `INSTRUCTION.md`.

### Comportamento

1. Dada uma vaga PT com seção Requisitos (fixture anônimo no repo de testes — **não** um CV real de pessoa), `buildJobSpec` / `extractJobFromText`:
   - `keywords` **não** contém `com`, `para`, `que`, `ncia`, `experi` como entradas de topo;
   - contém pelo menos um skill explícito da vaga (ex. `java` ou `spring`, folded);
   - `mustHave.length` entre 1 e 8;
   - `excerpt` é não-vazio, ≤ ~1200 chars, cortado em fronteira de palavra, e não contém chrome do tipo “this button displays”.
2. Vaga EN equivalente: keywords incluem termos da Requirements list, não só `the`/`with`/`role`.
3. `tailor_cv` / `tailor_letter` / `revise_in_place` `buildContext` incluem `jobSpec` com os três campos; `templateInstruction` **continua** a ser passado quando o modelo tem arquivo (testes do #65 seguem verdes).
4. Instrução de sistema dos três passos deixa explícito: JobSpec = overlap da vaga; mustHave **não** é biografia do candidato; `templateInstruction` = voz/layout.
5. `emphasizeProfileForJob` reordena bullets que mencionam um `mustHave` mesmo que `keywords[]` antigo fosse stopword.
6. Allowlist de **claims** inalterada neste PR (sem `rawText` inteiro na lista). Nenhum teste de `textLooksGrounded` deve passar a aceitar empregador inventado.
7. Caminho Manual (`provider === null`) continua a gerar HTML determinístico; não exige LLM.

### Testes / docs

- Unit: `src/lib/job/` (extract + `buildJobSpec`) + prompts (`jobSpec` no JSON) + `emphasizeProfileForJob` / `src/lib/cv/build.ts`.
- Não quebrar `src/lib/templates/instruction.test.ts` (catálogo, headings, cap, no sample-name leak).
- Atualizar no **mesmo** PR: `docs/reference/prompt-factory.md` (JobSpec no tailor), uma linha em `docs/ROADMAP.md` (hold do JobSpec → “Slice A in progress/shipped”), e **não** reabrir `templates/SCHEMA.md` além de talvez uma linha “JobSpec vive no código de job/tailor, não no MD”.
- Fixtures: texto de vaga inventado / anonimizado. **Proibido** colar narrativa de candidato, empregadores reais de PDF Harvard/Stanford, ou fatos pessoais.

### Fora do PR 1 (falha se entrar)

- Mudança de `textLooksGrounded` / filtro de seções do CV.
- Default wizard `both` ou troca silenciosa Harvard → BR.
- Persistência de `mustHave` em `ApplicationSchema` (opcional depois, se o desk quiser mostrar requisitos).
- Conteúdo novo em `templates/**/INSTRUCTION.md`.

### Verificação manual sugerida (não bloqueia merge de A)

Generate com conexão ready + modelo curated: o user JSON (log de teste ou inspeção) mostra `templateInstruction` começando em `## Voice / language` **e** `jobSpec.excerpt` / `mustHave`. Generate Manual: CV ainda monta; bullets com overlap de requisito sobem. Sem isso no unit test, não misturar live LLM no CI.

---

## 7. Decisão pedida ao owner

1. **Go Slice A** como próximo PR de implementação (recomendado).
2. Se quiser **só** defaults (letter-only / Harvard / BR), isso é Slice C e **não** substitui JobSpec.
3. Grounding (Slice B) só depois de A mergeado — senão não há vocabulário limitado da JD.

Este artefato não implementa nada do acima.
