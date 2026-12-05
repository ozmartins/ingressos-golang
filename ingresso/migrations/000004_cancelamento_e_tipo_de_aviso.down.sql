ALTER TABLE ingresso.registros_notificacao
    DROP CONSTRAINT tipo_valido,
    DROP COLUMN tipo;

DROP INDEX IF EXISTS ingresso.ingressos_por_sessao;

DROP TABLE ingresso.sessoes_canceladas;
