ALTER TABLE notificacao.registros_notificacao
    DROP CONSTRAINT tipo_valido,
    DROP COLUMN tipo;

DROP INDEX IF EXISTS notificacao.ingressos_por_sessao;

DROP TABLE notificacao.sessoes_canceladas;
