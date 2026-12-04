# Contrato: POST /api/v1/ingressos/validar (notificação)

Fonte de verdade: `notificacao/internal/adapter/http/openapi/openapi.yaml`.

Requisição: `{"codigo_qr": "CIN1.…"}` com `Authorization: Bearer <token com portaria-validar>`.

| HTTP | Corpo | Veredito na tela |
|---|---|---|
| 200 | `{valido: true, mensagem, ingresso_id, utilizado_em}` | Entrada autorizada |
| 409 | `{valido: false, mensagem}` | Ingresso já utilizado |
| 404 | `{valido: false, mensagem}` | Ingresso inválido |
| 401 | problem+json | Sessão expirada (encerra a sessão) |
| 403 | problem+json | Sem permissão para validar |
| 429 | problem+json, `Retry-After` | Muitas validações seguidas |
| outro | — | Não foi possível validar (HTTP n) |
| rede/tempo | — | Serviço indisponível; ingresso não validado |
