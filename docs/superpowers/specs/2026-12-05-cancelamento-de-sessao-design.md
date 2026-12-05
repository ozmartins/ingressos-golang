# Cancelamento de sessão: invalidar ingressos e estornar pagamentos

Data: 2026-12-05 · Serviços afetados: `pagamento`, `notificacao` (e um ajuste pequeno no `front`)

## Por quê

Hoje, quando o catálogo cancela uma sessão (`sessao.cancelada`), só o `estoque` reage, e só sobre reservas **pendentes**. Quem já comprou:

- continua com o ingresso `VALIDO`: a `notificacao` não assina o evento, e `Ingresso.Cancelar()` nunca é chamado;
- continua cobrado: o `pagamento` não conhece estorno.

Há ainda uma brecha de corrida: com a sessão cancelada durante uma cobrança em andamento, o `estoque` cancela a reserva, mas o `pagamento` cobra assim mesmo e publica `pagamento.sucesso`, e a `notificacao` emite um ingresso `VALIDO` para uma sessão que não vai acontecer.

## Objetivos

1. Ao cancelar uma sessão, todo ingresso `VALIDO` dela passa a `CANCELADO` (a portaria passa a responder `nao_valido`) e o cliente recebe um aviso de cancelamento.
2. Toda transação `PAGO` da sessão é estornada no adquirente, e o estorno é anunciado (`pagamento.estornado`); o cliente recebe um aviso de estorno.
3. Transações ainda sem forma escolhida são canceladas, e escolher a forma numa sessão cancelada é recusado.
4. A corrida acima converge: pagamento aprovado depois do cancelamento é estornado, e ingresso que chegaria depois do cancelamento nasce `CANCELADO`.

## Fora do escopo

- `estoque`: reservas `CONFIRMADA` da sessão continuam como estão (as poltronas de uma sessão cancelada não voltam à venda). Nenhuma mudança no serviço.
- Estorno parcial, reembolso manual, conciliação de `PENDENTE_VERIFICACAO` (fica como está; se um dia virar `PAGO`, a regra do objetivo 2 o alcança).
- Ingressos/transações antigos sem `sessao_id` (anteriores às migrações `000002`/`000004`): não são achados pelo cancelamento.
- Canal real de e-mail: o notificador continua simulado.

## Anti-objetivos

- Ingresso de sessão cancelada aceito na portaria.
- Cliente cobrado sem ingresso e sem estorno.
- Estorno em dobro (duas réplicas, ou reentrega da mensagem, estornando a mesma transação duas vezes).

## Abordagens consideradas

1. **Em cadeia:** só o `pagamento` assina `sessao.cancelada`; a `notificacao` cancela o ingresso ao receber `pagamento.estornado`. Um único dono da regra, mas o ingresso continua válido enquanto o estorno não sai.
2. **Em paralelo (escolhida):** `pagamento` e `notificacao` assinam `sessao.cancelada` e reagem cada um por conta própria; a `notificacao` também assina `pagamento.estornado` para avisar do estorno. O ingresso cai na hora, mesmo com o adquirente fora; o custo é que cada serviço guarda a sua lista de sessões canceladas para tratar a corrida.

Escolhida pela pessoa responsável: **2**.

## Desenho

### Contrato novo: `pagamento.estornado`

Publicado pelo `pagamento` na exchange `cinema.eventos`, `message_id` = id da transação (o mesmo dos outros fatos dela; o consumidor distingue pela routing key/fila):

```json
{ "evento": "PAGAMENTO_ESTORNADO", "versao": 1, "ocorrido_em": "...",
  "transacao_id": "...", "reserva_id": "...", "usuario_id": "...",
  "valor_total": "42.00", "estornado_em": "...", "motivo": "SESSAO_CANCELADA",
  "sessao_id": "...", "poltronas_ids": ["A1"] }
```

`sessao_id`/`poltronas_ids` seguem as mesmas regras de `pagamento.sucesso` (omitidos se a transação não os tiver).

### `pagamento`

- **Domínio (`transacao`)**: status novo `ESTORNADO` (final, anunciável); motivo novo `SESSAO_CANCELADA`; transição `Estornar(agora)` só a partir de `PAGO`, que grava `EstornadoEm` e volta `ResultadoAnunciado` para `false` (o estorno é um anúncio novo). `MontarFato` passa a montar `pagamento.estornado` para `ESTORNADO`.
- **Porta `Adquirente`**: ganha `Estornar(ctx, Estorno{TransacaoID, CodigoGateway, ValorTotal}) (ResultadoEstorno, error)`. O simulado aprova sempre, ou falha com `ErrIndisponivel` quando `Indisponivel`.
- **Migração `000005`**: tabela `pagamento.sessoes_canceladas (sessao_id PK, cancelada_em)`; coluna `estornado_em`; CHECK de status com `ESTORNADO`; índice em `transacoes(sessao_id)`.
- **Consumidor de `sessao.cancelada`** (fila `pagamento.sessao-cancelada`, DLQ `.dlq`). Numa transação: grava a sessão em `sessoes_canceladas` (`ON CONFLICT DO NOTHING`) e cancela as transações `AGUARDANDO_FORMA` da sessão com motivo `SESSAO_CANCELADA` (anunciadas como `pagamento.falhou`, que o `estoque` já ignora para reserva em estado final). `PROCESSANDO` não é tocada: a cobrança termina e, se aprovada, cai no estorno. Idempotente por construção (inserção condicional + guarda de status).
- **`EscolherForma`**: recusa (409, código novo `SESSAO_CANCELADA`) se a sessão da transação estiver em `sessoes_canceladas`.
- **Varredura (`VarrerCobrancas`)**: passo novo `estornarSessoesCanceladas`: busca, em lote, transações `PAGO` cuja sessão está em `sessoes_canceladas`, reivindica cada uma (mesma técnica de `ReivindicarCobranca`, para que duas réplicas não estornem a mesma), chama `Adquirente.Estornar`, aplica `Estornar` e persiste; o anúncio sai pelo passo `republicarAnunciosPendentes` já existente. Falha no adquirente: libera e tenta na próxima varredura. Isso cobre tanto o estorno em massa quanto a corrida (pago depois do cancelamento).
- **OpenAPI**: `ESTORNADO` no enum de status e o erro `SESSAO_CANCELADA` no `POST`.

### `notificacao`

- **Topologia AMQP**: hoje declara uma fila só; passa a declarar três, cada uma com sua DLQ: `notificacao.pagamento-sucesso` (existente), `notificacao.sessao-cancelada` (`sessao.cancelada`) e `notificacao.pagamento-estornado` (`pagamento.estornado`).
- **Migração `000004`**: tabela `notificacao.sessoes_canceladas (sessao_id PK, cancelada_em)`; índice em `ingressos_emitidos(sessao_id)`; coluna `tipo` em `registros_notificacao` (`EMISSAO` padrão, `CANCELAMENTO`, `ESTORNO`, com CHECK).
- **Domínio**: `aviso.Registro` ganha `Tipo`; o `Notificador` recebe o tipo do aviso.
- **Caso de uso `CancelarIngressosDaSessao`** (consome `sessao.cancelada`): numa transação grava a sessão em `sessoes_canceladas` e faz `UPDATE ... SET status='CANCELADO' WHERE sessao_id=? AND status='VALIDO' RETURNING ...`; depois avisa (`CANCELAMENTO`) só os ingressos que esta execução mudou, então a reentrega não repete aviso. `UTILIZADO` fica como está.
- **`EmitirIngresso`**: se a sessão do anúncio está em `sessoes_canceladas`, o ingresso nasce `CANCELADO` (o cliente o vê em Meus ingressos) e o aviso é de `CANCELAMENTO`, não de emissão.
- **Caso de uso `RegistrarEstorno`** (consome `pagamento.estornado`): procura o ingresso pela `reserva_id`. Se existe e está `VALIDO`, cancela; se não existe (o estorno chegou antes do `pagamento.sucesso`), cria-o já `CANCELADO` a partir do payload, e o `pagamento.sucesso` que vier depois cai no `CriarSeAusente` e não faz nada. Em seguida, aviso `ESTORNO` (uma vez por ingresso: não registra se já houver aviso `ESTORNO` para ele).

### `front`

- `StatusPagamento` ganha `ESTORNADO`, incluído em `FINAIS` para o polling da página de pagamento parar; a página trata o caso como a sessão cancelada (mensagem de que o valor foi estornado).

## Testes esperados

- Domínio: transições `PAGO → ESTORNADO` e recusa a partir dos demais; `MontarFato` para `ESTORNADO`.
- Casos de uso com dublês: cancelamento de sessão no pagamento (cancela só `AGUARDANDO_FORMA`), `EscolherForma` recusada, varredura estorna `PAGO` e libera em falha do adquirente; na notificação, cancelamento só de `VALIDO`, aviso só dos mudados, emissão em sessão cancelada nasce `CANCELADO`, estorno antes do sucesso cria o ingresso cancelado.
- Integração (`-tags=integration`): migrações novas sobem e descem; reentrega de `sessao.cancelada` não duplica avisos nem estornos.
- Validação na portaria de ingresso cancelado devolve `nao_valido`.

## Decisões deixadas ao construtor

Nomes exatos de funções, colunas e códigos de erro além dos citados; tamanho do lote do estorno (reusar `VARREDURA_LOTE`); se o consumidor da notificação vira um consumidor por fila ou um com roteamento por routing key. Documentar as filas novas em `README.md`/`CLAUDE.md` e atualizar `docs/chamadas-entre-aplicacoes.svg`.
