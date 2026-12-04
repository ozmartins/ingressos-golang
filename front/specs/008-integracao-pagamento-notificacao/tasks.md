# Tasks: Pagamento real e emissão do ingresso no checkout

**Input**: `specs/008-integracao-pagamento-notificacao/` (spec, plan, research, contracts)

## Phase 1: Setup
- [x] T001 Proxies `/pagamento` (8083) e `/notificacao` (8084) em `vite.config.ts` e `nginx.conf`

## Phase 2: Foundational
- [x] T002 `src/api/http.ts`: `NaoAutenticado` e `esperar(ms, sinal)` abortável
- [x] T003 [P] Tipos `Pagamento`, `Ingresso`, `FormaPagamento` em `src/api/tipos.ts`

## Phase 3: US1 — cartão + ingresso emitido (P1) 🎯 MVP
- [x] T004 [P] [US1] Testes de `src/api/pagamento.ts` (404 repete, 409s, 401, 429/503, desfechos)
- [x] T005 [P] [US1] Testes de `src/api/notificacao.ts` (lista, espera, 5xx passageiro, 401)
- [x] T006 [US1] Implementar `src/api/pagamento.ts` (`escolherForma`, `consultarPagamento`, `pagarReserva`)
- [x] T007 [US1] Implementar `src/api/notificacao.ts` (`listarMeusIngressos`, `aguardarIngresso`)
- [x] T008 [US1] `PaginaPagamento.tsx`: acompanhamento real, recusa, expiração, verificação pendente, 401 → login
- [x] T009 [US1] PDF com o `codigoIngresso` da notificação (`dominio/ingressoPdf.ts`, `infra/gerarPdf.ts`)

## Phase 4: US2 — PIX (P2)
- [x] T010 [US2] Teste "PIX: dispensa o cartão e envia a forma PIX" em `PaginaPagamento.test.tsx`
- [x] T011 [US2] `fieldset.escolha-forma` com rádios Cartão/PIX, botão "Pagar com PIX", `pagar(reservaId, forma, token, sinal)`
- [x] T012 [US2] Estilos `.escolha-forma` em `src/index.css`

## Phase 5: Polish
- [x] T013 `npm test`, `npm run lint`, `npx tsc -b`
- [x] T014 Fluxo real no compose (aprovado, recusado, PIX) e `front/README.md` atualizado
