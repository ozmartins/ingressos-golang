# Research: Pagamento real e emissão do ingresso

## Decisão: repetir a escolha da forma enquanto a transação não existir
- **Por quê**: a transação é criada pelo consumo assíncrono de `reserva.criada`; logo após o `POST /bloqueios` o `POST` do pagamento pode responder 404.
- **Alternativas**: endpoint síncrono no pagamento (mudaria o desenho orientado a eventos); esperar um tempo fixo (frágil).

## Decisão: polling com intervalo de 1 s e teto de voltas (90 no pagamento, 30 no ingresso)
- **Por quê**: os serviços não oferecem push (SSE/WebSocket) para o navegador; o teto evita espera infinita e cobre o `PENDENTE_VERIFICACAO`.

## Decisão: o código do ingresso vem da notificação
- **Por quê**: é o único código aceito em `POST /ingressos/validar` (assinado com HMAC). O código do pedido local passa a ser só rótulo de exibição.

## Decisão: PIX sem tela de QR
- **Por quê**: o adquirente é simulado e o serviço de pagamento não gera payload PIX; a tela explica que a cobrança é simulada.
