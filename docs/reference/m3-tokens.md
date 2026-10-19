# Tokens Material 3 (U-F2-1)

Acompanhamento do gerador em `scripts/gen-m3-tokens.mjs`. O CSS
`src/lib/theme/m3-tokens.generated.css` **não** é importado pelo app (U-F2-2).
Semente: `#1e4d6b`. SchemeTonalSpot, contraste **0**. Sem overrides de marca.

Companions: [STACK.md](../design/STACK.md) · ADR
[003](../decisions/003-material-3-padrao.md) (não alterado neste item).

---

## Paper: hex fixos, não cópia do tema claro

O plano v3.8 §2.2 (fora deste repositório) dizia que os tokens paper seriam
copiados do **esquema claro gerado**. O gerador **não** faz isso.

`--intro-paper-*` são os hex atuais de `.paper-sheet` em `src/app.css` (superfície
do currículo, sempre clara). O teste compara `.paper-sheet` × esses tokens. A
aparência do documento não muda.

U-F2-2(a) deve tratar igualdade paper × tema claro gerado como **não aplicável**.

---

## Contraste opcional (alto contraste)

O 3º argumento de `SchemeTonalSpot` (nível de contraste HCT) fica em **0** no
artefato commitado. O gerador aceita `--contrast <n>` só com `--stdout` ou
`--report-stdout`, para experimentação; não grava por cima do CSS canônico.

Alto contraste **não** entra neste item (plano: opcional `[I]`). Sem segundo
esquema no app.

---

## `--intro-caution` + container — pendente

§2.2 prevê uma cor caution harmonizada (`--intro-caution` + container). Não é
critério da linha U-F2-1 e **nenhum item posterior atribui dono**. Hoje só
existe `--intro-paper-caution` (hex fixo do paper).

Não inventar esse papel no gerador. Dono: **pendente** (UX / plano; não Eng
neste PR).

---

## Relatório de contraste

Tabela gerada (não editar): [`m3-contrast.generated.md`](./m3-contrast.generated.md).
Regenerar com `bun run gen:m3-tokens`.

---

## Locks: Bun vs `package-lock.json` (Eng)

Gerente oficial: **Bun** (`AGENTS.md`, `STACK.md`; CI: `bun install --frozen-lockfile`).
O repo também tem `package-lock.json` na raiz (histórico npm). `#81` adicionou
`@material/material-color-utilities@0.4.0` só em `package.json` + `bun.lock`; o
`package-lock.json` **não** cita o pacote.

Este PR **não** remove nem regenera o lock npm: falta evidência de que nenhum
fluxo (local, docs, `legacy/`) depende dele. Item de higiene **Eng**: atualizar
(`npm install --package-lock-only`) **ou** decidir se o arquivo deve existir.

---

## Gate Q-F0-T — `color-mix`

Não há checklist do gate fora do ADR 003 (intocado aqui). Item para a auditoria
estática de CSS (alvo Safari 16.0 / webkit2gtk 2.36):

- `color-mix()` é **Safari 16.2+** (ausente em 16.0 e 16.1).
- No CSS gerado: só os 3 `--intro-paper-*-wash` (hex `--md-sys-color-*` estão no
  piso). `src/app.css` já usa `color-mix` (não é novidade deste gerador).
- Suporte no WebKitGTK 2.36 do Ubuntu 22.04: **não verificado**.

`.gitattributes`: o CSS gerado é `linguist-generated` com `eol=lf`.
