-- O que o ingresso comprou (sessão e poltronas), vindo de pagamento.sucesso, para
-- a listagem "meus ingressos". Anuláveis: ingressos emitidos antes não têm.
ALTER TABLE ingresso.ingressos_emitidos ADD COLUMN sessao_id VARCHAR(36);
ALTER TABLE ingresso.ingressos_emitidos ADD COLUMN poltronas TEXT;
