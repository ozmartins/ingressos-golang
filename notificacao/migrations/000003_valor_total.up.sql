-- Valor pago pela reserva, vindo de pagamento.sucesso, para o ingresso em PDF da
-- listagem. Anulável: ingressos emitidos antes não têm.
ALTER TABLE notificacao.ingressos_emitidos ADD COLUMN valor_total DECIMAL(10, 2);
