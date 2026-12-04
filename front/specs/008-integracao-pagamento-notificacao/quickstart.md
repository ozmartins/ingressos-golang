# Quickstart

1. `cp .env.example .env` (se ainda não existir) e `docker compose up --build` na raiz de `ingressos-golang`.
2. Abra http://localhost:5173, entre com o usuário `ufsc`, escolha uma sessão futura e reserve assentos.
3. Cartão: pague com qualquer cartão válido; a confirmação mostra o código do ingresso (`CIN1.…`) e o PDF.
4. Recusa: use uma sessão cujo total termine em `,13` (recusado) ou `,66` (sem saldo).
5. PIX: escolha "PIX" e acione "Pagar com PIX"; confira em http://localhost:8083/docs (ou no banco) `forma_pagamento = PIX`.
6. Testes: `cd front && npx vitest run src/api src/componentes/PaginaPagamento.test.tsx`.
