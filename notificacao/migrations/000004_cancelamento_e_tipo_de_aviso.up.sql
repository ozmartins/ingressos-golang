-- Cancelamento de sessão. A notificação guarda as sessões canceladas (vindas de
-- sessao.cancelada) para que um ingresso que chegue depois do cancelamento
-- (pagamento aprovado durante a corrida) já nasça CANCELADO.
CREATE TABLE notificacao.sessoes_canceladas (
    sessao_id    VARCHAR(36) PRIMARY KEY,
    cancelada_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Serve ao cancelamento em massa dos ingressos de uma sessão.
CREATE INDEX ingressos_por_sessao ON notificacao.ingressos_emitidos (sessao_id);

-- Do que trata cada aviso. Os registros existentes são todos de emissão.
ALTER TABLE notificacao.registros_notificacao
    ADD COLUMN tipo VARCHAR(20) NOT NULL DEFAULT 'EMISSAO',
    ADD CONSTRAINT tipo_valido CHECK (tipo IN ('EMISSAO','CANCELAMENTO','ESTORNO'));
