# Servico-Notificacao

Emite os ingressos digitais da plataforma de cinema a partir de pagamentos
confirmados, avisa a pessoa e disponibiliza o bilhete para o aplicativo do
cliente e para a portaria da sala.

É a ponta da cadeia: consome `pagamento.sucesso`, `sessao.cancelada` e
`pagamento.estornado` do RabbitMQ e **não publica evento nenhum**.

## O que faz

| Operação | Como | Quem usa |
|---|---|---|
| Emitir ingresso | consumo de `pagamento.sucesso` | assíncrono, ninguém espera |
| Cancelar ingressos da sessão | consumo de `sessao.cancelada` | assíncrono; avisa cada dono |
| Registrar estorno | consumo de `pagamento.estornado` | assíncrono; ingresso fica `CANCELADO`, aviso de estorno |
| Listar meus ingressos | `GET /api/v1/ingressos/meus-ingressos` | aplicativo do cliente (JWT) |
| Validar na entrada | `POST /api/v1/ingressos/validar` | catraca da portaria (JWT do client `portaria-svc`, papel `portaria-validar`) |

Contrato completo em `internal/adapter/http/openapi/openapi.yaml`, servido em `/openapi.yaml`.

## Três decisões que explicam o código

1. **A emissão única mora no banco.** `UNIQUE (reserva_id)` mais
   `INSERT ... ON CONFLICT DO NOTHING RETURNING *`: a linha do ingresso **é** o
   registro de "já processei". Não há tabela de mensagens processadas nem trava
   distribuída.
2. **A baixa na portaria é uma escrita condicionada.**
   `UPDATE ... WHERE id = $1 AND status = 'VALIDO'`. Uma linha afetada é a
   autorização; o motivo da recusa é uma segunda pergunta, feita só quando a
   primeira já disse não. É o que garante uma única autorização sob leituras
   simultâneas.
3. **A falha do aviso morre onde acontece.** O erro do notificador é capturado e
   nunca propagado: o ingresso continua válido e a mensagem é confirmada. Uma
   falha de e-mail não pode virar reprocessamento.

## Variáveis de ambiente

Variável ausente ou malformada **impede o processo de subir**, e o erro lista
todas as pendências de uma vez. Valor inválido numa variável com padrão também é
erro de largada — não cai silenciosamente no padrão.

**Obrigatórias, sem padrão**

| Variável | Para quê |
|---|---|
| `DATABASE_URL` | PostgreSQL (o `search_path` é fixado no código, no schema `notificacao`) |
| `RABBITMQ_URL` | RabbitMQ |
| `JWKS_URL`, `JWT_ISSUER`, `JWT_AUDIENCE` | validação do token do Keycloak |
| `INGRESSO_QR_SEGREDO` | assinatura do código de acesso |

> Subir sem `INGRESSO_QR_SEGREDO` emitiria ingressos que a portaria nunca
> validaria. Por isso o processo recusa subir, e por isso o segredo **nunca** é
> gerado automaticamente: cada reinício invalidaria todos os ingressos já
> emitidos.

**Com padrão**

| Variável | Padrão |
|---|---|
| `HTTP_PORT` | `8080` |
| `AMQP_EXCHANGE` | `cinema.eventos` |
| `AMQP_EXCHANGE_DLX` | `cinema.eventos.dlx` |
| `AMQP_FILA_PAGAMENTO_SUCESSO` | `notificacao.pagamento-sucesso` |
| `AMQP_FILA_SESSAO_CANCELADA` | `notificacao.sessao-cancelada` |
| `AMQP_FILA_PAGAMENTO_ESTORNADO` | `notificacao.pagamento-estornado` |
| `AMQP_PREFETCH` | `10` |
| `AMQP_LIMITE_ENTREGAS` | `3` (tentativas, não reentregas) |
| `NOTIFICADOR_MODO` | `enviar` (`falhar` exercita o caminho de erro) |
| `NOTIFICADOR_TIMEOUT` | prazo para o canal de aviso responder (padrão `10s`) |

## Rodar

```bash
docker compose -f ../docker-compose.yml up -d rabbitmq keycloak
export DATABASE_URL='postgres://notificacao:notificacao@localhost:5434/cinema?sslmode=disable'
make migrate-up
make run
```

As tabelas da notificação vivem no schema `notificacao`, não em `public`: a
migração cria o schema e qualifica cada objeto, e o serviço fixa o `search_path`
no pool de conexões. Para inspecionar o banco com `psql`, aponte o `search_path`
antes (`SET search_path TO notificacao;`) ou qualifique as tabelas. A tabela
de controle do golang-migrate (`schema_migrations`) mora no mesmo schema: em
`public` os quatro serviços disputariam uma só.

## Documentação da API

O contrato é servido pelo próprio serviço: `/openapi.yaml` devolve o documento e
`/docs` abre o Swagger UI sobre ele — http://localhost:8084/docs no compose. Nenhum dos dois exige credencial:
pedir token para ler o contrato barraria justamente quem ainda vai integrar.

O contrato fica em `internal/adapter/http/openapi/openapi.yaml`, embutido no binário
com `go:embed` e servido como está.

## Testar

```bash
make test              # domínio, casos de uso e contrato HTTP — sem docker
make test-integration  # Testcontainers: concorrência, quarentena, medições
make lint
```

Domínio e operações expostas têm teste obrigatório. Percentual de linhas cobertas não é portão em
lugar nenhum deste serviço.

## Uma regra que o código guarda em silêncio

O `codigo_qr` **nunca** vai para mensagem de erro. Um código de acesso exposto
é um ingresso utilizável, e a assinatura não protege contra quem simplesmente
copia o código inteiro. O que identifica a operação é o `ingresso_id`.
