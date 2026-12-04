# Data Model

## notificacao.ingressos_emitidos (colunas acrescentadas)

| Coluna | Tipo | Origem | Nulo |
|---|---|---|---|
| `sessao_id` | UUID | `pagamento.sucesso.sessao_id` | sim (ingressos antigos) |
| `poltronas` | TEXT (JSON de rótulos) | `pagamento.sucesso.poltronas_ids` | sim |
| `valor_total` | DECIMAL(10,2) | `pagamento.sucesso.valor_total` | sim |

## Ingresso (API)

`ingresso_id`, `reserva_id`, `codigo_qr`, `status`, `criado_em`, `utilizado_em?`, `sessao_id` (string|null), `poltronas` (string[], vazia se desconhecida), `valor_total` (number|null).

## Front

- **IngressoDetalhado**: `{ ingresso, sessao: { filmeTitulo, classificacao?, posterUrl, cinemaNome, sala, inicio } | null, poltronas }`.
- **DadosPdf**: subconjunto de `ReservaPagamento` (`reservaId`, filme, cinema, sala, início, rótulos, `precoCentavos = total/assentos`, `taxaCentavos = 0`, `totalCentavos`).
