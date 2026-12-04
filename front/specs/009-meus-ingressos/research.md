# Research: "Meus ingressos"

## Decisão: back-end enriquecido (em vez de o front cruzar com o estoque)
- **Por quê**: a notificação é dona do ingresso; levar sessão/assentos/valor no fato evita que o front dependa de rotas do estoque e funciona mesmo depois de a reserva expirar ou ser limpa.
- **Alternativas**: consultar a reserva no estoque por id (exigiria rota nova e acoplaria o front ao estoque).

## Decisão: `valor_total` como decimal exato
- **Por quê**: o pagamento grava `DECIMAL(10,2)` e publica número JSON; a notificação usa `json.Number` → texto → `DECIMAL`, e a API devolve número sem perder os centavos (`84.00`). O front converte para centavos inteiros.

## Decisão: código do pedido derivado da reserva
- **Por quê**: em "Meus ingressos" não há o horário de expiração usado antes no hash; o id da reserva existe nas duas telas e é estável.
