-- O que a reserva comprou (sessão e poltronas), vindo de reserva.criada. Não
-- participa da cobrança: segue no fato pagamento.sucesso para que a notificação
-- descreva o ingresso. Anuláveis: transações antigas não têm.
ALTER TABLE pagamento.transacoes_pagamento ADD COLUMN sessao_id VARCHAR(36);
ALTER TABLE pagamento.transacoes_pagamento ADD COLUMN poltronas TEXT;
