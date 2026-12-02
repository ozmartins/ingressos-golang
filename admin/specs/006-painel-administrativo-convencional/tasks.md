# Tasks: Painel Administrativo Convencional

**Input**: Design documents from `/specs/006-painel-administrativo-convencional/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/telas.md, quickstart.md

**Tests**: incluídos — a constituição (IV) exige testes automatizados para comportamento de negócio. Lógica pura roda em ambiente `node`; componentes usam `// @vitest-environment jsdom`.

**Convenções**: caminhos relativos a `ingressos-golang/admin/`. Commits direto na `master` (Conventional Commits, em inglês). `[P]` = arquivos distintos, sem dependência de tarefa incompleta.

## Phase 1: Setup

- [X] T001 Instalar dependências em `package.json`/`package-lock.json`: `react-router-dom` (runtime) e `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom` (dev) via `npm install`
- [X] T002 [P] Ajustar `vite.config.ts`/`tsconfig.json` se necessário para os testes de componente (manter `environment: 'node'` por padrão; incluir tipos de `@testing-library/jest-dom`; criar `src/testes/preparar.ts` com o matcher `jest-dom` e `afterEach(cleanup)`, registrado em `test.setupFiles` sem afetar testes em `node`)

---

## Phase 2: Foundational (bloqueia todas as histórias)

**⚠️ CRÍTICO**: o build só volta a passar ao final desta fase (troca do terminal pelo esqueleto do painel).

- [X] T003 Mover `src/terminal/api/{cliente,oidc,sessao,tabela,formularios,fakes}.ts` e seus testes (`cliente.test.ts`, `oidc.test.ts`, `sessao.test.ts`, `tabela.test.ts`, `formularios.test.ts`) para `src/api/` com `git mv`, ajustando imports
- [X] T004 Em `src/api/oidc.ts`, trocar o tipo `Linha` por resultado simples `{ ok: boolean; mensagem: string; sessao?: Sessao }`; expor `iniciarLogin` com gravação da rota de retorno em `sessionStorage` (`oidc:retorno`) e `lerRetorno()`; atualizar `src/api/oidc.test.ts`
- [X] T005 Em `src/api/sessao.ts`, manter apenas `Sessao` e `SEM_SESSAO` e adicionar `nomeDoUsuario(token)` (decodifica o payload, `preferred_username`/`name`, sem validar assinatura); remover `login` por client credentials, `logout` e `mascarar`; atualizar `src/api/sessao.test.ts` (nome do usuário, token inválido → `null`)
- [X] T006 [P] Criar `src/api/valores.ts` com formatadores de valor para string (data/hora local pt-BR, preço em R$, rótulos de status/idioma/tipo de assento, Ativo/Inativo, fileiras resumidas) portados de `src/terminal/api/formatar.ts`, e teste `src/api/valores.test.ts`
- [X] T007 [P] Criar `src/api/mensagens.ts`: `interpretarErro(resposta | FalhaRequisicao) → ErroApi { status, titulo, detalhe?, porCampo, geral }` (lê `title`/`detail`/`errors[{campo,mensagem}]`; falha `rede`/`timeout` com textos em português; 401 e 403 com mensagens próprias) e teste `src/api/mensagens.test.ts`
- [X] T008 Criar `src/api/catalogo.ts` sobre `cliente.ts`/`tabela.ts`: `listar(controller, consulta)`, `obter`, `criar`, `atualizar`, `remover`, `estado()` retornando `Resultado<T> = { ok: true, dados } | { ok: false, erro: ErroApi }`, com `Base` e `token` injetados; teste `src/api/catalogo.test.ts` com `fetch` falso (reaproveitar `fakes.ts` movido em T003)
- [X] T009 Criar `src/api/recursos.ts` com a configuração declarativa dos quatro recursos conforme `data-model.md` (rótulos, rotas, colunas, detalhes, filtros, `formularioCriar`/`formularioEditar` a partir de `FORMULARIOS`, `relacionados`, `descricaoRemocao`) e teste `src/api/recursos.test.ts` (colunas cobrem os campos listáveis do terminal; formulários batem com `formularios.ts`)
- [X] T010 Remover o terminal: apagar `src/terminal/` restante (`Terminal.tsx`, `despachar*`, `dialogo*`, `historico*`, `linhas*`, `comandos*`, `api/formatar*`, `api/argumentos*`, `api/tabela` antigos se sobrarem) e `src/estilos.css` antigo
- [X] T011 [P] Reescrever `src/estilos.css` como tema claro de painel: variáveis CSS (cores, espaçamento, raio, sombra), fonte do sistema, layout (grid barra lateral + conteúdo), cabeçalho, tabela, botões (primário/perigo/secundário), campos de formulário, erros, `<dialog>`, avisos, estados (carregando/vazio/erro), foco visível e contraste AA, `@media (max-width: 767px)` com menu recolhível
- [X] T012 Criar `src/sessao/ContextoSessao.tsx`: provedor com `token`, `usuario`, `entrar()`, `sair()`, `expirar()` e hook `useSessao()`; `Base` e `ConfigOidc` derivados de `VITE_KEYCLOAK_URL` como no `Terminal.tsx` antigo; teste `src/sessao/ContextoSessao.test.tsx`
- [X] T013 [P] Criar `src/layout/Avisos.tsx` (provedor + `useAvisos()`, região `aria-live`, sucesso some em ~5 s, erro até dispensar) com teste
- [X] T014 [P] Criar `src/layout/Layout.tsx`, `src/layout/MenuLateral.tsx`, `src/layout/Cabecalho.tsx` conforme `contracts/telas.md` (menu com `NavLink`/`aria-current`, botão de menu em telas estreitas, área de sessão Entrar/usuário+Sair) com teste de renderização anônima × autenticada
- [X] T015 [P] Criar `src/componentes/Estado.tsx` (carregando / vazio / erro com **Tentar de novo**) e `src/componentes/useRemoto.ts` (hook `EstadoRemoto<T>` com recarregar e cancelamento ao desmontar), com testes
- [X] T016 Reescrever `src/App.tsx` e `src/main.tsx`: `BrowserRouter`, provedores (sessão, avisos), `Layout` e rotas de `contracts/telas.md` com telas provisórias; `/` redireciona para `/filmes`; rota `*` → `src/telas/NaoEncontrada.tsx`; atualizar `<title>` e meta em `index.html` para "Painel administrativo — Cinema"
- [X] T017 Rodar `npm test` e `npm run build`; ambos devem passar antes de seguir

**Checkpoint**: esqueleto do painel no ar, sem terminal.

---

## Phase 3: User Story 1 — Navegar e consultar o catálogo (P1) 🎯 MVP

**Goal**: menu lateral, tabelas e detalhes dos quatro recursos, com estados e paginação.
**Independent Test**: roteiro 1, 2, 8 e 9 do `quickstart.md`.

- [X] T018 [P] [US1] Criar `src/componentes/Tabela.tsx` (colunas de `recursos.ts`, linha clicável com link para o detalhe, contêiner com rolagem horizontal, `<caption>` e `scope="col"`) com teste `src/componentes/Tabela.test.tsx`
- [X] T019 [P] [US1] Criar `src/componentes/Paginacao.tsx` ("Página X de Y · N registros", Anterior/Próxima desabilitados nos limites) com teste
- [X] T020 [P] [US1] Criar `src/componentes/Filtros.tsx` dirigido por `recursos.ts` (select de status/ativo, data, ids relacionados) sincronizado com a query string, com teste
- [X] T021 [US1] Criar `src/telas/ListaRecurso.tsx`: lê `page`/`page_size`/filtros da URL, chama `catalogo.listar`, mostra Filtros + Tabela + Paginação e os estados carregando/vazio/erro; teste `src/telas/ListaRecurso.test.tsx` (lista, vazio, erro com nova tentativa, mudança de página)
- [X] T022 [US1] Criar `src/telas/DetalheRecurso.tsx`: carrega por id, mostra `detalhes` formatados, estados e "não encontrado" para 404; teste `src/telas/DetalheRecurso.test.tsx`
- [X] T023 [US1] Ligar `ListaRecurso`/`DetalheRecurso` às rotas `/<recurso>` e `/<recurso>/:id` em `src/App.tsx` e conferir manualmente o roteiro 1 do quickstart

**Checkpoint**: painel somente leitura utilizável (MVP).

---

## Phase 4: User Story 2 — Autenticar-se (P1)

**Goal**: Entrar/Sair, estado de sessão no cabeçalho e guarda de rotas de escrita.
**Independent Test**: roteiro 3 e 9 do `quickstart.md`.

- [X] T024 [US2] Criar `src/sessao/RetornoLogin.tsx`: em `/` com `?code&state`/`?error`, chama `concluirLogin`, atualiza a sessão, `navigate(retorno, { replace: true })` e dispara aviso de sucesso/erro; teste com `concluirLogin` falso (sucesso, estado inválido, recusa)
- [X] T025 [P] [US2] Criar `src/sessao/ExigeSessao.tsx` (bloco "Entre para continuar" com botão **Entrar** que guarda a rota) com teste (anônima vê o bloco; autenticada vê o conteúdo)
- [X] T026 [US2] Tratar 401 em `src/api/catalogo.ts`/telas: chamar `expirar()` e avisar "entre novamente"; tratar 403 como "sem permissão para esta operação"; testes em `src/api/catalogo.test.ts` e `src/sessao/ContextoSessao.test.tsx`
- [X] T027 [US2] Integrar `RetornoLogin` à rota `/` em `src/App.tsx` e ocultar/desabilitar com dica os botões de escrita (**Novo**, **Editar**, **Remover**) quando anônima, em `ListaRecurso.tsx` e `DetalheRecurso.tsx`; teste correspondente

**Checkpoint**: fluxo de login completo; escrita ainda não implementada.

---

## Phase 5: User Story 3 — Criar, editar e remover (P2)

**Goal**: formulários, edição pré-preenchida, editor de fileiras e remoção confirmada.
**Independent Test**: roteiro 4, 5 e 6 do `quickstart.md`.

- [X] T028 [P] [US3] Criar `src/api/formulario.ts` (lógica pura): `valoresIniciais(campos, registro?)` (ISO → `datetime-local`, boolean, decimal, padrão), `validarTudo(campos, valores) → { erros, corpo }` usando `converter`/`montarCorpo`, `mapearErrosApi(erro, campos)`; teste `src/api/formulario.test.ts` (todos os erros de uma vez — SC-005; conversão de data local → ISO; campos ocultos na atualização)
- [X] T029 [P] [US3] Criar `src/componentes/CampoFormulario.tsx` (mapeia `CampoDef.tipo` → controle HTML com `<label for>`, obrigatoriedade, `aria-describedby`/`aria-invalid`, valor padrão) com teste
- [X] T030 [P] [US3] Criar `src/componentes/CampoRelacionado.tsx` (select populado por `catalogo.listar` do recurso relacionado; fallback para input UUID se a listagem falhar) com teste
- [X] T031 [P] [US3] Criar `src/componentes/EditorFileiras.tsx` (adicionar/remover linha: letra A–Z até 5, assentos ≥ 1, tipo NORMAL/PCD/NAMORADEIRA; usa `CAMPO_FILEIRA_*` de `formularios.ts`) com teste
- [X] T032 [P] [US3] Criar `src/componentes/DialogoConfirmacao.tsx` sobre `<dialog>` modal (foco inicial em **Cancelar**, Esc cancela, botão perigo) com teste
- [X] T033 [US3] Criar `src/telas/FormularioRecurso.tsx` (criar e editar): pré-carga com `obter` na edição, validação ao enviar com foco no primeiro inválido, bloqueio de duplo envio, erros da API junto dos campos e preservação do digitado, sucesso → volta à lista com aviso; teste `src/telas/FormularioRecurso.test.tsx` (campos obrigatórios vazios, envio válido, erro 400 da API por campo, duplo clique envia uma vez)
- [X] T034 [US3] Adicionar a ação **Remover** (com `DialogoConfirmacao`) a `src/telas/DetalheRecurso.tsx` e `ListaRecurso.tsx`: confirmada remove e recarrega; cancelada não chama a API; erro da API (ex.: 409) mostra a mensagem e mantém o registro; teste correspondente (SC-007)
- [X] T035 [US3] Ligar as rotas `/<recurso>/novo` e `/<recurso>/:id/editar` (envolvidas em `ExigeSessao`) e os botões **Novo**/**Editar** em `src/App.tsx`, `ListaRecurso.tsx` e `DetalheRecurso.tsx`; ajustar `recursos.ts` para o editor de fileiras só na criação de salas

**Checkpoint**: CRUD completo pelo painel.

---

## Phase 6: User Story 4 — Estado do serviço (P3)

**Goal**: tela `/estado` equivalente ao `health`.
**Independent Test**: roteiro 7 do `quickstart.md`.

- [X] T036 [US4] Criar `src/telas/EstadoServico.tsx`: chama `catalogo.estado()`, mostra indicador ok/indisponível (cor + texto), dependências devolvidas, hora da consulta e **Atualizar**; indisponível não afeta o restante; teste `src/telas/EstadoServico.test.tsx` (saudável, 503, falha de rede)
- [X] T037 [US4] Ligar a rota `/estado` e o item de menu em `src/App.tsx`/`src/layout/MenuLateral.tsx`

---

## Phase 7: Polish & Cross-Cutting

- [X] T038 [P] Revisão de acessibilidade (FR-012): ordem de foco, foco visível, rótulos, `aria-live`, contraste AA; ajustes em `src/estilos.css` e componentes; adicionar teste de navegação por teclado no formulário
- [X] T039 [P] Revisão de responsividade (FR-011/SC-006) a 360/768/1280 px: menu recolhido, sem rolagem horizontal da página; ajustes em `src/estilos.css`
- [X] T040 [P] Atualizar `README.md` do `admin/` (painel convencional em vez de terminal; telas, login, scripts, proxies) e, se aplicável, a seção do frontend em `ingressos-golang/CLAUDE.md` e em `ingressos-golang/README.md`/`urls.txt` que mencione o "terminal"
- [X] T041 Varredura final por resquícios do terminal: `grep -ri "terminal\|fósforo\|Linha" src index.html` sem ocorrências relevantes (SC-004); remover dependências/estilos órfãos
- [X] T042 Executar `npm test` e `npm run build` (saída 0, sem erros/avisos no console) e o roteiro completo de `quickstart.md`; conferir `docker compose up --build admin` com link direto `/filmes` (FR-015)
- [X] T043 Commitar na `master` por etapa lógica (Conventional Commits, em inglês), sem criar branch

---

## Dependencies & Execution Order

- **Setup (T001–T002)** → **Foundational (T003–T017)** → histórias.
- Dentro da fundação: T003 → T004/T005 → T008/T009 (T006, T007 em paralelo após T003) → T010 → T011/T013/T014/T015 em paralelo → T012 → T016 → T017.
- **US1 (P1)** depende só da fundação; **US2 (P1)** depende da fundação (e se integra às telas de US1: T027); **US3 (P2)** depende de US1 (telas base) e US2 (guarda/sessão); **US4 (P3)** depende só da fundação e pode rodar em paralelo a US2/US3.
- **Polish** após as histórias desejadas.

## Parallel Examples

- Fundação: T006, T007 | T011, T013, T014, T015.
- US1: T018, T019, T020 em paralelo; depois T021 → T022.
- US3: T028, T029, T030, T031, T032 em paralelo; depois T033 → T034 → T035.
- US4 (T036–T037) em paralelo com US3 por pessoas/sessões distintas.

## Implementation Strategy

1. **MVP**: Setup + Foundational + US1 → painel somente leitura, já sem terminal (valida a troca visual pedida).
2. + US2 (login) → + US3 (escrita) → + US4 (estado) → Polish.
3. Parar e validar com o `quickstart.md` ao fim de cada história.
