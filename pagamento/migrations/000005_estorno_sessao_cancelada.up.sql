-- Cancelamento de sessão. O catálogo anuncia sessao.cancelada; o pagamento
-- guarda a sessão aqui para (1) recusar a escolha de forma depois disso e
-- (2) estornar, na varredura, toda transação paga dela, inclusive a que for
-- aprovada depois do cancelamento (cobrança em andamento).
CREATE TABLE pagamento.sessoes_canceladas (
    sessao_id    VARCHAR(36) PRIMARY KEY,
    cancelada_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- estorno_emitido é a reivindicação do estorno (como cobranca_emitida para a
-- cobrança): só quem a vira de false para true chama o adquirente, e duas
-- réplicas nunca estornam a mesma transação.
ALTER TABLE pagamento.transacoes_pagamento
    ADD COLUMN estornado_em    TIMESTAMPTZ,
    ADD COLUMN estorno_emitido BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE pagamento.transacoes_pagamento
    DROP CONSTRAINT status_valido,
    DROP CONSTRAINT pago_em_so_quando_pago,
    ADD CONSTRAINT status_valido CHECK (status IN
        ('AGUARDANDO_FORMA','PROCESSANDO','PAGO','RECUSADO','CANCELADO','PENDENTE_VERIFICACAO','ESTORNADO')),
    -- A transação estornada foi paga antes: guarda o instante do pagamento.
    ADD CONSTRAINT pago_em_so_quando_pago CHECK
        ((status IN ('PAGO','ESTORNADO')) = (pago_em IS NOT NULL)),
    ADD CONSTRAINT estornado_em_so_quando_estornado CHECK
        ((status = 'ESTORNADO') = (estornado_em IS NOT NULL));

CREATE INDEX transacoes_por_sessao ON pagamento.transacoes_pagamento (sessao_id);
