# Quickstart

1. `docker compose up --build` em `ingressos-golang` (aplica as migrações 000004 do pagamento e 000002/000003 da notificação).
2. Compre um ingresso em http://localhost:5173 e abra "Meus ingressos" na barra de conta.
3. Confira filme, cinema, sala, horário, assentos e o filtro por situação.
4. Acione "Baixar ingresso (PDF)": o total deve ser igual ao valor pago.
5. Testes: `cd notificacao && make test` (+ `make test-integration`); `cd front && npx vitest run src/dominio/meusIngressos.test.ts src/componentes/PaginaMeusIngressos.test.tsx`.
