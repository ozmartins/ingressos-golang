# Contratos consumidos

Fonte de verdade: `pagamento/internal/adapter/http/openapi/openapi.yaml` e `notificacao/internal/adapter/http/openapi/openapi.yaml`.

| Chamada (via proxy) | Respostas tratadas |
|---|---|
| `POST /pagamento/api/v1/pagamentos/reserva/{id}` `{"forma_pagamento": "PIX" \| "CARTAO_CREDITO"}` | 202 aceita; 404 transação ainda não existe (repete); 409 `forma-pagamento-ja-escolhida` (acompanha); 409 `reserva-expirada` (`ReservaExpirada`); 401; 429/503 passageiros |
| `GET /pagamento/api/v1/pagamentos/reserva/{id}` | 200 `Pagamento`; 404 (repete); 401 |
| `GET /notificacao/api/v1/ingressos/meus-ingressos` | 200 `Ingresso[]`; 401; 5xx passageiro |

Todas com `Authorization: Bearer <token da pessoa>` (papel `cliente`).
