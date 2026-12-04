# Tasks: Página "Meus ingressos" com detalhes e PDF

## Phase 1: Foundational (back-end)
- [x] T001 pagamento: `sessao_id`/`poltronas` na transação (migração 000004) e em `pagamento.sucesso` (`omitempty`)
- [x] T002 notificacao: `SessaoID`/`Poltronas` no ingresso e no `Anuncio` (migração 000002), API e OpenAPI
- [x] T003 Setup de integração aplica todas as migrações por glob (pagamento e notificacao)

## Phase 2: US1 — lista com detalhes (P1) 🎯 MVP
- [x] T004 [P] [US1] Testes de `dominio/meusIngressos.ts` (detalhar com cache, ordenar, filtrar)
- [x] T005 [US1] `api/catalogo.ts`: `buscarSessao`, `buscarSala`
- [x] T006 [US1] `dominio/meusIngressos.ts` e `componentes/PaginaMeusIngressos.tsx` + rota `/meus-ingressos` e link na barra de conta
- [x] T007 [US1] Testes da página (login, vazio, erro, filtro, 401)

## Phase 3: US2 — PDF (P2)
- [x] T008 [US2] notificacao: `valor_total` no `Anuncio` (validado > 0), no ingresso (migração 000003), na API e no OpenAPI; testes de unidade, contrato e integração
- [x] T009 [US2] front: `valor_total` em `Ingresso`, `dadosPdf(item)`, `DadosPdf` e `codigoPedido` derivado da reserva
- [x] T010 [US2] Botão "Baixar ingresso (PDF)" no cartão, estado "Gerando PDF…" e aviso de falha; testes

## Phase 4: Polish
- [x] T011 `make test` e `make lint` nos serviços; `npm test`, `npm run lint`, `npx tsc -b` no front
- [x] T012 Compra real no compose e download do PDF conferido (total = valor pago)
