# Data Model

Sem armazenamento novo no front. Tipos consumidos (em `src/api/tipos.ts`):

- **FormaPagamento**: `'PIX' | 'CARTAO_CREDITO'`.
- **Pagamento**: `transacao_id`, `reserva_id`, `status` (`AGUARDANDO_FORMA | PROCESSANDO | PAGO | RECUSADO | CANCELADO | PENDENTE_VERIFICACAO`), `forma_pagamento`, `valor_total`.
- **Ingresso**: `ingresso_id`, `reserva_id`, `codigo_qr`, `status` (`VALIDO | UTILIZADO | CANCELADO`), `criado_em` (+ campos da feature 009).

Transições vistas pela página: `AGUARDANDO_FORMA → PROCESSANDO → PAGO | RECUSADO | PENDENTE_VERIFICACAO`; `CANCELADO` quando a reserva expira.
