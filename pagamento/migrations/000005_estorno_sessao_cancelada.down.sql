-- Não apaga dados: com linhas ESTORNADO no banco, recriar a CHECK antiga falha
-- e a reversão para, de propósito.
DROP INDEX IF EXISTS pagamento.transacoes_por_sessao;

ALTER TABLE pagamento.transacoes_pagamento
    DROP CONSTRAINT estornado_em_so_quando_estornado,
    DROP CONSTRAINT pago_em_so_quando_pago,
    DROP CONSTRAINT status_valido,
    ADD CONSTRAINT status_valido CHECK (status IN
        ('AGUARDANDO_FORMA','PROCESSANDO','PAGO','RECUSADO','CANCELADO','PENDENTE_VERIFICACAO')),
    ADD CONSTRAINT pago_em_so_quando_pago CHECK ((status = 'PAGO') = (pago_em IS NOT NULL));

ALTER TABLE pagamento.transacoes_pagamento
    DROP COLUMN estorno_emitido,
    DROP COLUMN estornado_em;

DROP TABLE pagamento.sessoes_canceladas;
