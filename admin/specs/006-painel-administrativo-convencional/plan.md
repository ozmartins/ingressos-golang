# Implementation Plan: Painel Administrativo Convencional

**Branch**: `006-painel-administrativo-convencional` (commits direto na `master`) | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/006-painel-administrativo-convencional/spec.md`

## Summary

A interface de terminal (`src/terminal/Terminal.tsx` e a camada de comandos/diálogo/histórico) é substituída por um painel administrativo: layout com barra lateral e cabeçalho, telas de listagem (tabela, filtros, paginação), detalhe, formulários de criar/editar, confirmação de remoção, tela de estado do serviço e botões Entrar/Sair. A camada de acesso à API do catálogo (`cliente.ts`), o login OIDC com PKCE (`oidc.ts`), a tabela declarativa de endpoints (`tabela.ts`) e as definições/validações de campos (`formularios.ts`) são **reaproveitadas** (movidas para `src/api/`). Toda a formatação de saída em texto (`formatar.ts`, `linhas.ts`) é substituída por formatadores que produzem valores de exibição para células HTML. Adiciona-se roteamento (links diretos + botão voltar, FR-013) e testes de componentes. Sem mudanças no catálogo, no Keycloak ou no empacotamento (nginx/Dockerfile já servem SPA com `try_files`).

## Technical Context

**Language/Version**: TypeScript estrito, React 19, Node.js 24

**Primary Dependencies**: existentes (React, Vite, Vitest) + **novas**: `react-router-dom` (roteamento, FR-013); dev: `jsdom`, `@testing-library/react`, `@testing-library/user-event` (testes de componentes). Sem biblioteca de UI: CSS próprio (ver research.md)

**Storage**: N/A (token só em memória; `sessionStorage` apenas para `state`/`verifier` do PKCE e para a rota de retorno pós-login, já usado hoje para os dois primeiros)

**Testing**: Vitest. Lógica pura em ambiente `node` (formatação de valores, mapeamento registro→campos de formulário, montagem de corpo, filtros/paginação); componentes (formulário, confirmação de remoção, tabela/estados, guarda de login) em `jsdom` por arquivo (`// @vitest-environment jsdom`); verificação manual via `quickstart.md`

**Target Platform**: Navegadores modernos, de 360 px a desktop

**Project Type**: web (frontend single-page em `admin/`)

**Performance Goals**: listagem visível em até 10 s após abrir (SC-001), na prática limitada pela API; navegação entre telas sem recarregar a página

**Constraints**: API do catálogo, realm Keycloak, `nginx.conf`, `Dockerfile` e proxy do Vite inalterados (FR-015); sem `any`; acessibilidade por teclado (FR-012)

**Scale/Scope**: ~4 recursos × (lista, detalhe, formulário) reaproveitando componentes genéricos dirigidos por uma configuração declarativa por recurso; 1 layout; 1 tela de estado; remoção de ~10 arquivos do terminal

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio | Conformidade |
|-----------|--------------|
| I. Simplicidade e YAGNI | PASS com justificativa: `react-router-dom` é exigido por FR-013 (links diretos/voltar) e não há alternativa menor que cubra rotas aninhadas e navegação declarativa; libs de teste de componente exigidas por FR-005/FR-006/FR-008 (comportamento de negócio na UI). Sem biblioteca de UI, sem estado global (estado de sessão via Context simples) |
| II. Isolamento do Frontend | PASS: só código de `admin/`; comunicação apenas pelos contratos REST do catálogo já usados |
| III. Tipagem Estrita | PASS: `strict` mantido; configuração dos recursos tipada por união literal |
| IV. Verificação Obrigatória | PASS: testes automatizados + `npm run build` + quickstart, console sem erros |
| V. Preservação do Workspace | PASS: remove somente o código do terminal, que esta feature substitui (FR-014); `.claude/`, `.specify/`, `specs/`, `.gitignore`, `.dockerignore` intocados |

Re-check pós-design: sem violações; Complexity Tracking não necessário. Nota: a constituição e o README descrevem o frontend como `web/` e como "terminal"; o README deve ser atualizado nesta feature (tarefa).

## Project Structure

### Documentation (this feature)

```text
specs/006-painel-administrativo-convencional/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/telas.md   # rotas, telas e comportamento de cada uma
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (admin/)

```text
src/
├── main.tsx                 # monta <App/>
├── App.tsx                  # provedores (sessão) + rotas
├── estilos.css              # reescrito: tema claro de painel (tokens CSS, layout, tabela, formulário)
├── api/                     # (movido de src/terminal/api; sem dependência de Linha)
│   ├── cliente.ts           # reaproveitado (requisitar, montarUrl, FalhaRequisicao)
│   ├── oidc.ts              # reaproveitado; mensagens viram texto simples (sem Linha)
│   ├── sessao.ts            # só SEM_SESSAO/Sessao; login por client credentials removido
│   ├── tabela.ts            # reaproveitado (Definicao, TABELA)
│   ├── formularios.ts       # reaproveitado (CampoDef, converter, montarCorpo)
│   ├── recursos.ts          # NOVO: config por recurso (colunas, filtros, rótulos, formulário)
│   ├── valores.ts           # NOVO: formatação de valores (data, preço, rótulo, situação) → string
│   ├── mensagens.ts         # NOVO: resposta de erro da API (ProblemDetails) → mensagem + erros por campo
│   └── catalogo.ts          # NOVO: listar/obter/criar/atualizar/remover/health sobre cliente.ts
├── sessao/
│   ├── ContextoSessao.tsx   # token em memória, entrar/sair, usuário exibível
│   └── RetornoLogin.tsx     # conclui o code do Keycloak e volta à rota de origem
├── layout/                  # Layout, MenuLateral, Cabecalho, Aviso (toast)
├── componentes/             # Tabela, Paginacao, Filtros, CampoFormulario, EditorFileiras,
│                            #   DialogoConfirmacao, Estado (carregando/vazio/erro)
├── telas/                   # ListaRecurso, DetalheRecurso, FormularioRecurso, EstadoServico, NaoEncontrada
└── (removidos) terminal/    # Terminal.tsx, despachar, dialogo, historico, linhas, comandos, formatar, *.test.ts correspondentes
```

**Structure Decision**: componentes genéricos dirigidos por `recursos.ts` (um objeto por recurso) em vez de quatro conjuntos de telas, porque os quatro recursos seguem o mesmo CRUD e a tabela/formulários já são declarativos. Testes ficam ao lado dos arquivos.
