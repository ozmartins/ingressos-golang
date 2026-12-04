# Contrato: GET /api/v1/ingressos/meus-ingressos

Fonte de verdade: `notificacao/internal/adapter/http/openapi/openapi.yaml` (schema `Ingresso`).

```json
[
  {
    "ingresso_id": "…", "reserva_id": "…", "codigo_qr": "CIN1.…",
    "status": "VALIDO", "criado_em": "2026-12-03T23:40:00Z",
    "sessao_id": "…", "poltronas": ["A1", "A2"], "valor_total": 60.10
  }
]
```

`sessao_id` e `valor_total` são sempre presentes (podem ser `null`); `poltronas` é sempre um array. O teste de contrato da listagem compara as chaves exatamente.

## Evento pagamento.sucesso (campos usados)

`transacao_id`, `reserva_id`, `usuario_id`, `pago_em`, `valor_total` (número), `sessao_id?`, `poltronas_ids?`. Valor ≤ 0 ou não numérico vai para quarentena.
