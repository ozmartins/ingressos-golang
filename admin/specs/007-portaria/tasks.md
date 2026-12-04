# Tasks: Tela de Portaria no painel administrativo

## Phase 1: Setup
- [x] T001 Proxy `/notificacao` em `admin/vite.config.ts` e `admin/nginx.conf`; `Base.notificacao` (`cliente.ts`, `fakes.ts`, `ContextoSessao.tsx`)
- [x] T002 Usuário `portaria` em `catalogo/keycloak/realm-cinema.json`; `PORTARIA_USER_PASSWORD` no compose e no `.env.example`; admin depende de `notificacao` saudável

## Phase 2: US1 — validar a entrada (P1) 🎯 MVP
- [x] T003 [P] [US1] `src/api/portaria.test.ts`: corpo, token, URL e mapeamento de cada status
- [x] T004 [US1] `src/api/portaria.ts` (`validarIngresso`, `Veredito`); `RespostaBruta.retryAfter`
- [x] T005 [US1] `src/telas/Portaria.tsx` + rota `/portaria` em `ExigeSessao` + item "Portaria" no `MenuLateral`
- [x] T006 [US1] Estilos `.portaria__form`, `.veredito--*`, `.portaria__historico`

## Phase 3: US2 — causas não ligadas ao ingresso (P2)
- [x] T007 [US2] `src/telas/Portaria.test.tsx`: 403, 401 (encerra sessão e mantém o código), rede, recusas, histórico, foco

## Phase 4: Polish
- [x] T008 `npx vitest run`, `npx tsc -b`, `npx vite build` no admin
- [x] T009 Usuário `portaria` criado no Keycloak em execução via `kcadm.sh`; admin reconstruído; validação real conferida no navegador
- [x] T010 README, CLAUDE.md e `urls.txt` atualizados
