# Research: Painel Administrativo Convencional

## R1 — Biblioteca de UI

- **Decision**: CSS próprio (tokens em variáveis CSS, layout flex/grid), sem biblioteca de componentes.
- **Rationale**: Constituição I (YAGNI). O painel tem poucos padrões (menu, tabela, formulário, diálogo, aviso); controlá-los à mão evita dependência pesada e mantém o bundle pequeno. O `<dialog>` nativo cobre o diálogo de confirmação com foco controlado (FR-012).
- **Alternatives**: MUI/Ant Design/shadcn — mais rápidos para visual "convencional", porém adicionam grande dependência e acoplamento sem necessidade; Tailwind — exige build/config adicional. Podem ser reavaliados se o painel crescer.

## R2 — Roteamento

- **Decision**: `react-router-dom` (rotas por caminho, BrowserRouter).
- **Rationale**: FR-013 exige links diretos e botão voltar; rotas aninhadas (`/filmes`, `/filmes/novo`, `/filmes/:id`, `/filmes/:id/editar`) e navegação declarativa. nginx (`try_files ... /index.html`) e o dev server do Vite já fazem fallback de SPA, então nenhuma configuração muda (FR-015).
- **Alternatives**: roteador próprio por `location.hash` — evita dependência, mas reimplementa parâmetros, links ativos e histórico; rejeitado por custo de manutenção.

## R3 — Retorno do login (OIDC) com roteamento

- **Decision**: manter `redirect_uri = ${origin}/` e o fluxo PKCE de `oidc.ts`. Antes de redirecionar para o Keycloak, gravar a rota atual em `sessionStorage` (`oidc:retorno`); ao detectar `?code&state` na raiz, um componente `RetornoLogin` conclui a troca, limpa a query com `navigate(retorno, { replace: true })` e mostra aviso de sucesso/erro.
- **Rationale**: não exige registrar novas redirect URIs no realm (FR-015); atende "sem perder a tela" (US2-3).
- **Alternatives**: `redirect_uri` por rota — exigiria alterar o realm; rejeitado.

## R4 — Nome do usuário no cabeçalho

- **Decision**: decodificar (somente leitura, sem validar assinatura) o payload do `access_token` para `preferred_username`/`name`; fallback "Autenticado".
- **Rationale**: apenas exibição; a validação real é da API. Sem chamada extra ao `userinfo`.
- **Alternatives**: endpoint userinfo — outra requisição e CORS/proxy extra.

## R5 — Formulários e validação

- **Decision**: reaproveitar `CampoDef`/`converter` de `formularios.ts` para validar a string de cada campo e `montarCorpo` para o JSON; os componentes mapeiam `tipo` → controle HTML (`texto`→input/textarea, `inteiro`→number, `decimal`→text numérico, `datahora`→`datetime-local`, `opcao`→select, `logico`→checkbox, `uuid`→select de entidades relacionadas quando houver listagem, senão input; `fileiras`→`EditorFileiras`). Validação ocorre ao enviar (todos os erros de uma vez, SC-005) e ao sair do campo.
- **Rationale**: mesmas regras do terminal (FR-005), sem duplicar lógica; a conversão `datahora` já trata local→ISO.
- **Alternatives**: biblioteca de formulários (react-hook-form/zod) — redundante com `converter`.
- **Open point resolvido**: campos `uuid` (ex.: `cinema_id` da sala, `filme_id`/`sala_id` da sessão) usam `<select>` populado pela listagem do recurso relacionado (com busca simples por digitação do navegador); isso evita copiar UUIDs, que é a maior dor do terminal. Se a listagem falhar, cai para input de texto com validação de UUID.

## R6 — Edição: pré-preenchimento

- **Decision**: ao editar, `obter` o registro e converter cada valor JSON em string do campo (`datahora` ISO → valor local de `datetime-local`; `logico` → boolean; `decimal` → string). Campos ausentes no formulário de atualização (ex.: `cinema_id`/`fileiras` da sala, `sala_id` da sessão) não são exibidos, como no terminal (`SALA_ATUALIZAR`, `SESSAO_ATUALIZAR`).
- **Rationale**: preserva o contrato atual da API.

## R7 — Paginação e filtros

- **Decision**: lista usa `page`/`page_size` (padrão 20 no painel) e mostra "Página X de Y · N registros" com Anterior/Próxima; filtros definidos em `recursos.ts` a partir de `Definicao.filtros` (status/ativo como select; ids como select de relacionados; `data` como input date). Estado de página/filtros na query string da URL (links diretos, FR-013).
- **Rationale**: resolve o caso de listas grandes (spec, Edge Cases) e mantém paridade com `listar` do terminal.

## R8 — Estado de carregamento/erro e avisos

- **Decision**: hook simples `useRecurso` (estado `carregando | ok | erro`) por tela, sem cache global; avisos (sucesso/erro) por um provedor de toasts com `role="status"`/`role="alert"`; erros da API (ProblemDetails com `errors[{campo,mensagem}]`) são mapeados para erros por campo quando o `campo` casar com um campo do formulário, senão viram aviso/banner (FR-010).
- **Rationale**: o formato de erro já é tratado em `formatarErro`; reaproveitar a leitura de `title/detail/errors` em `mensagens.ts`.

## R9 — Testes de componente

- **Decision**: `jsdom` + `@testing-library/react` + `user-event`, ativados por docblock `@vitest-environment jsdom` nos arquivos de teste de UI; o ambiente padrão permanece `node` para a lógica pura existente.
- **Rationale**: Constituição IV; evita mudar a suíte atual.

## R10 — Remoção do terminal

- **Decision**: remover `src/terminal/` (menos `api/` movido para `src/api/`) e os testes associados (`comandos`, `despachar`, `dialogo`, `historico`, `linhas`, `formatar` de tabela de texto); portar para a nova estrutura os testes de `cliente`, `oidc`, `tabela`, `formularios`, `argumentos`(avaliar: `argumentos.ts` só serve ao terminal → remover). Remover `login <client_id> <client_secret>` (`sessao.login`, `mascarar`).
- **Rationale**: FR-014 e Assumptions. O comando `exit` e `help` deixam de existir.
