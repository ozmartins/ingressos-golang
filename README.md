# Ingressos

Plataforma de venda de ingressos de cinema em quatro microsserviços Go, com
PostgreSQL, Redis, RabbitMQ e Keycloak, orquestrados por um único
[`docker-compose.yml`](docker-compose.yml) na raiz.

## Serviços

| Serviço | Papel | Superfícies |
|---|---|---|
| [`catalogo/`](catalogo/README.md) | Navegação e cadastro de filmes, cinemas, salas e sessões; dono do preço da sessão | REST (JWT), servidor gRPC, produtor AMQP |
| [`estoque/`](estoque/README.md) | Dono da disponibilidade das poltronas; reserva (consultando preço e status da sessão no catálogo), confirma e libera assentos | REST (JWT), cliente gRPC do catálogo, consumidor/produtor AMQP |
| [`pagamento/`](pagamento/README.md) | Cobra de forma assíncrona a reserva criada | REST (JWT), consumidor/produtor AMQP |
| [`notificacao/`](notificacao/README.md) | Emite o ingresso digital e valida na portaria | REST (JWT de pessoa e JWT do dispositivo de portaria), consumidor AMQP |

O fluxo assíncrono é `reserva.criada` → `pagamento.sucesso` / `pagamento.falhou`
→ emissão do ingresso. Se a sessão é cancelada (`sessao.cancelada`), os ingressos
dela são cancelados e os pagamentos estornados (`pagamento.estornado`).

## Papel de cada componente e como se comunicam

Esta seção foi escrita a partir do código-fonte (rotas, casos de uso, adaptadores
AMQP/HTTP e clientes do front), não só das specs.

### Visão geral

```
                      ┌──────────────┐  login (OIDC + PKCE)   ┌──────────┐
   navegador ────────▶│ front / admin│───────────────────────▶│ Keycloak │
                      └──────┬───────┘                        └────┬─────┘
          REST + Bearer JWT  │                    JWKS (valida JWT)│ (todas as APIs)
        ┌────────────────────┼─────────────────┐                   │
        ▼                    ▼                 │                   │
  ┌──────────┐  ObterSessao (gRPC) ┌──────────┐│
  │ catalogo │◀────────────────────│ estoque  ││
  └────┬─────┘                     └──┬───▲───┘│
       │ sessao.criada / .cancelada    │   │ pagamento.sucesso / .falhou
       └──────────────▶ RabbitMQ ◀─────┘   │
                  (exchange cinema.eventos)│
       reserva.criada ──▶ ┌───────────┐ ───┘
                          │ pagamento │── pagamento.sucesso ──▶ ┌─────────────┐
                          └───────────┘                        │ notificacao │
                                                               └─────────────┘
```

Há três estilos de comunicação, escolhidos por finalidade:

- **REST síncrono** entre o navegador e as APIs (consultar/gravar).
- **gRPC síncrono** entre serviços, quando quem chama precisa da resposta *agora*
  para decidir: o `estoque` lendo preço e status da sessão no `catalogo`
  (`catalogo.v1.CatalogoService/ObterSessao`, contrato em
  `catalogo/proto/catalogo/v1/catalogo.proto`, com cópia idêntica em `estoque/proto`).
- **Eventos assíncronos no RabbitMQ** (exchange `topic` `cinema.eventos`) quando
  um serviço apenas *anuncia um fato* e outros reagem no seu tempo. Nenhum
  serviço chama `pagamento` ou `notificacao` por HTTP.

### `catalogo` — o que existe e quanto custa

- **Papel:** fonte de verdade de filmes, cinemas, salas e sessões (horário, idioma,
  **preço base**, status). É dono do layout de poltronas de cada sala.
- **REST** (`/api/v1/filmes|cinemas|salas|sessoes`, CRUD): leituras são
  **públicas**; `POST/PUT/DELETE` exigem JWT do Keycloak.
- **Publica** (via caixa de saída transacional): `sessao.criada` (com o layout de
  poltronas da sala), `sessao.alterada` e `sessao.cancelada` (sessão removida).
  `estoque` consome `criada` e `cancelada`; `pagamento` e `notificacao` também
  consomem `cancelada`; `sessao.alterada` não tem consumidor.
- **Para quê:** separar o cadastro (muda pouco, lido muito) da venda. Publicar o
  layout no evento evita que o `estoque` precise consultar o catálogo para montar
  o mapa de assentos.

### `estoque` — quem pode sentar onde

- **Papel:** dono da disponibilidade de cada poltrona (livre → reservada →
  ocupada). É a única peça que garante que o mesmo assento não é vendido duas
  vezes (exclusão com `SELECT ... FOR UPDATE NOWAIT` no PostgreSQL; o Redis guarda
  só o índice de expiração).
- **REST** (JWT): `GET /api/v1/sessoes/{id}/poltronas` (mapa com status) e
  `POST /api/v1/sessoes/{id}/bloqueios` (reserva temporária; devolve `reserva_id`
  e `expira_em`, 10 min por padrão, no máximo 10 poltronas).
- **Chama o `catalogo` por gRPC** (`CatalogoService/ObterSessao`, com timeout e
  disjuntor) para confirmar que a sessão aceita reservas e calcular o
  `valor_total`. Assim o preço nunca vem do cliente.
- **Consome:** `sessao.criada` (cria a matriz de poltronas da sessão),
  `sessao.cancelada` (cancela as reservas pendentes), `pagamento.sucesso`
  (reserva → confirmada) e `pagamento.falhou` (libera as poltronas).
- **Publica:** `reserva.criada`, gravada na **mesma transação** da reserva
  (outbox), então a reserva e o anúncio nunca divergem.
- **Expira** sozinho reservas não pagas no prazo (varredura periódica + índice no
  Redis); perder o Redis só atrasa a liberação.

### `pagamento` — cobrar a reserva

- **Papel:** transforma uma reserva em uma cobrança e anuncia o resultado.
- **Consome** `sessao.cancelada`: guarda a sessão como cancelada e cancela as
  transações dela ainda em `AGUARDANDO_FORMA`; escolher a forma depois disso
  responde 409 `sessao-cancelada`. A varredura **estorna** toda transação `PAGO`
  de sessão cancelada (inclusive a aprovada depois do cancelamento), passando-a a
  `ESTORNADO`.
- **Consome** `reserva.criada`: cria a transação em `AGUARDANDO_FORMA`, com valor,
  dono (`usuario_id`) e prazo igual ao da reserva. Guarda também a sessão e as
  poltronas, que não entram na cobrança: só seguem no `pagamento.sucesso`.
- **REST** (JWT; só o dono da reserva enxerga/age): `GET
  /api/v1/pagamentos/reserva/{reserva_id}` consulta o estado e `POST` na mesma
  rota escolhe a forma (`PIX` ou `CARTAO_CREDITO`). Escolhida a forma, uma
  varredura aciona o adquirente, que hoje é **simulado** (centavos `.13` recusa,
  `.66` saldo insuficiente, `.99` trava, demais aprovam).
- **Publica:** `pagamento.sucesso` (com `sessao_id` e `poltronas_ids` da reserva)
  ou `pagamento.falhou` (inclusive por reserva expirada antes da cobrança ou
  sessão cancelada antes da escolha), e `pagamento.estornado` a cada estorno.
- **Para quê:** isolar o meio de pagamento (instável por natureza) do estoque; a
  reserva já segurou o assento, então a cobrança pode ser lenta, repetida ou falhar
  sem afetar a venda de outras sessões.

### `notificacao` — o ingresso

- **Papel:** emite e valida o ingresso digital.
- **Consome** `pagamento.sucesso`: cria o ingresso (código assinado por HMAC com
  `INGRESSO_QR_SEGREDO`; idempotente por reserva), guardando a sessão e as
  poltronas compradas e o valor pago, e dispara o aviso ao comprador (canal e-mail, hoje simulado).
  Se a sessão já foi cancelada, o ingresso nasce `CANCELADO`.
- **Consome** `sessao.cancelada`: cancela os ingressos `VALIDO` da sessão e avisa
  cada dono; e `pagamento.estornado`: deixa o ingresso da reserva `CANCELADO`
  (criando-o já cancelado se o estorno chegar antes do `sucesso`) e avisa do estorno.
  Ingresso `UTILIZADO` não muda. A portaria recusa ingresso cancelado.
- **REST:** `GET /api/v1/ingressos/meus-ingressos` (JWT do comprador, filtro por
  status; cada ingresso traz `sessao_id`, `poltronas` e `valor_total`) e
  `POST /api/v1/ingressos/validar` (exige o papel `portaria-validar`: o usuário
  `portaria` na tela Portaria do admin ou o client `portaria-svc` de um
  dispositivo; marca como utilizado e responde 200 autorizada, 409 reuso,
  404 desconhecido/inválido).
- **Para quê:** a emissão é consequência do pagamento, não parte dele; se o aviso
  falhar, o ingresso já está salvo e a venda não é desfeita.

### Fluxo ponta a ponta

Diagrama de raias com os papéis, os serviços e os eventos de cada passo: [`docs/fluxo-de-uso.html`](docs/fluxo-de-uso.html) (abra no navegador).

1. O usuário escolhe filme, cinema e sessão (`front` → `catalogo`, público).
2. Faz login no Keycloak e abre o mapa (`front` → `estoque`, JWT).
3. Seleciona assentos: `POST .../bloqueios`. O `estoque` consulta o `catalogo`,
   trava as poltronas e grava `reserva.criada` na caixa de saída.
4. `pagamento` consome `reserva.criada` e abre a transação.
5. A forma de pagamento é escolhida (`POST /pagamentos/reserva/{id}`) e a cobrança
   roda → `pagamento.sucesso` ou `pagamento.falhou`.
6. `estoque` confirma ou libera os assentos; em `sucesso`, `notificacao` emite o
   ingresso, consultável em `meus-ingressos` e validado na portaria.
7. Sem pagamento em 10 min, o `estoque` expira a reserva por conta própria.
8. Se o catálogo cancela a sessão (`sessao.cancelada`): o `estoque` cancela as
   reservas pendentes, a `notificacao` cancela os ingressos e o `pagamento`
   estorna os pagamentos (`pagamento.estornado`, que a `notificacao` usa para
   avisar do estorno).

### Garantias de entrega das mensagens

- **Outbox transacional** em `catalogo`, `estoque` (e anúncios de `pagamento`
  persistidos antes de publicar): o fato só sai se a mudança de estado foi gravada.
- **Consumidores idempotentes** (tabela de mensagens processadas e guardas de
  estado `WHERE status = ...`): reentrega do broker não duplica efeito.
- **Filas com fila morta (DLQ)** por consumidor: mensagem inválida ou que estoura o
  limite de entregas vai para `<fila>.dlq` em vez de travar a fila.
- **Autenticação:** todas as APIs validam o JWT do realm `cinema` pelo JWKS do
  Keycloak (`sub` vira o `usuario_id`); o `trace_id` atravessa REST e AMQP
  (OpenTelemetry → Jaeger; métricas em Prometheus).

### Frontends

Ambos são SPAs React + Vite, falam só com a API por REST e usam o Keycloak
(Authorization Code + PKCE, client `cinema-app`). Como as APIs não enviam CORS,
o servidor do Vite (e o nginx da imagem) faz proxy (`/catalogo` → `:8082`,
`/estoque` → `:8085`, `/pagamento` → `:8083`, `/notificacao` → `:8084` no front;
`/identidade` → `:8081` e `/notificacao` → `:8084` no admin).

- **[`front/`](front/README.md) — vitrine do público.** Lista filmes e cinemas,
  mostra a programação e os cinemas de cada filme (`catalogo`, sem login), exige
  login para ver o mapa de assentos e reservar (`estoque`), escolhe a forma de
  pagamento e acompanha a cobrança (`pagamento`), busca o ingresso emitido
  (`notificacao`) e oferece o PDF com o código da portaria, gerado no navegador
  (`jspdf`). Em "Meus ingressos" lista os ingressos da pessoa, com filme, cinema,
  sala, horário e assentos resolvidos no catálogo, e o PDF de cada ingresso
  válido com o valor pago. O pagamento aceita cartão ou PIX. Os dados do cartão são validados no navegador e nunca enviados: o
  `pagamento` só recebe a forma, e o adquirente simulado decide pelos centavos
  do total.
- **[`admin/`](admin/README.md) — painel administrativo.** Barra lateral, tabelas,
  formulários e confirmação de remoção para o CRUD de filmes, cinemas, salas e
  sessões do `catalogo` (token Keycloak), a tela de estado do serviço e a tela
  **Portaria**, que valida o código do ingresso (`notificacao`). É o caminho
  para cadastrar sessões, o que por sua vez dispara `sessao.criada` e provisiona as
  poltronas no `estoque`.

> **Validação na portaria:** no admin, entre com o usuário `portaria` (papel
> `portaria-validar`, senha `PORTARIA_USER_PASSWORD` do `.env`) e use a tela
> Portaria. Outros usuários (ex.: `ufsc`) recebem 403. Um dispositivo pode usar o
> client `portaria-svc` (client credentials) direto na API.

## Persistência: um banco, um schema por serviço

Os quatro serviços usam a mesma instância PostgreSQL e o mesmo banco (`cinema`),
mas **nenhum compartilha tabelas com outro**. Foi uma escolha para manter a
infraestrutura local simples (um único contêiner de banco); o isolamento é
feito por schema e por papel:

| Serviço | Schema | Papel (login) |
|---|---|---|
| `catalogo` | `catalogo` | `catalogo` |
| `estoque` | `estoque` | `estoque` |
| `pagamento` | `pagamento` | `pagamento` |
| `notificacao` | `notificacao` | `notificacao` |

- [`infra/postgres/init/01-papeis-e-schemas.sql`](infra/postgres/init/01-papeis-e-schemas.sql)
  cria cada schema com `AUTHORIZATION` do próprio papel, sem nenhum `GRANT`
  cruzado, e revoga `CREATE` no schema `public`. Um serviço não tem permissão
  para ler nem escrever no schema de outro.
- Cada serviço fixa o `search_path` no seu schema, tanto em runtime
  (`internal/adapter/postgres`) quanto nas migrations (a tabela
  `schema_migrations` também fica no schema do serviço).
- Nenhuma query ou migration referencia o schema de outro serviço. A troca de
  dados entre serviços acontece só por gRPC (consulta da sessão) e por mensagens AMQP.
- Separar em bancos físicos distintos exigiria apenas trocar a `DATABASE_URL` de
  cada serviço no `docker-compose.yml`; o código não muda.

## Observabilidade

Os quatro serviços emitem os três pilares, cada um em `internal/platform/obs`
(infraestrutura: o núcleo não a importa):

- **Logs**: `log/slog` em JSON no stdout, com `service` e, quando há span no
  contexto, `trace_id` e `span_id`. `LOG_LEVEL` aceita `debug|warn|error`.
- **Métricas** (`prometheus/client_golang`): `GET /metrics` na porta `OBS_ADDR`
  (`:9090`, só na rede do compose, fora da autenticação e do OpenAPI).
  `http_requests_total`, `http_request_duration_seconds` e
  `http_requests_in_flight` rotulam pelo **padrão da rota**, nunca pela URL;
  `amqp_messages_consumed_total`, `amqp_messages_published_total`,
  `amqp_message_processing_seconds`; no estoque também
  `estoque_reservas_expiradas_total` e `circuit_breaker_state`.
- **Traces** (OpenTelemetry, W3C Trace Context): exportados por OTLP/HTTP para
  `OTEL_EXPORTER_OTLP_ENDPOINT` (o Jaeger, no compose). Sem a variável os ids
  continuam sendo gerados, então os logs seguem com `trace_id`, mas nada sai.

O trace atravessa o RabbitMQ: o publicador injeta o `traceparent` nos headers da
mensagem e o consumidor o extrai. Como `reserva.criada` e os fatos do catálogo
passam pela caixa de saída, o `traceparent` da requisição é gravado na coluna
`outbox_eventos.traceparent` (migrações `estoque/000004` e `catalogo/000008`) e o
publicador continua o mesmo trace. Assim, uma reserva aparece num trace só:
`estoque POST /bloqueios` → `catalogo GET /sessoes/{id}` → `reserva.criada
publish` → `pagamento ... process`.

Também geram spans, sempre filhos do span em andamento: as consultas do GORM (sem
os valores das variáveis), os comandos do Redis (sem o texto do comando, que leva
o id da reserva) e a expiração de reservas por evento do Redis. O polling da
caixa de saída e as varreduras, que não têm span-pai, **não** geram trace (ver
`amostrador` em `obs.go`); senão cada consulta de 1 s viraria um trace de um span.

No frontend, `front/src/infra/telemetria.ts` instrumenta o `fetch`: o trace começa
no navegador e o `traceparent` segue pelo proxy do Vite até o catálogo e o
estoque. Os spans do navegador vão por `/otlp` (proxy do Vite) à porta 4318 do
Jaeger. `VITE_TELEMETRIA=off` desliga. O Keycloak, em outra origem, gera span
mas não recebe o cabeçalho.

**Limite conhecido**: a cobrança é feita pela varredura do `pagamento`, depois de
quem paga escolher a forma; esse trecho (`pagamento.sucesso|falhou` → estoque e
notificação) forma um segundo trace, sem ligação com o primeiro. Ligá-los exigiria
guardar o `traceparent` na transação de pagamento, o que toca o domínio.

O Grafana (`:3000`, anônimo) já sobe com as fontes Prometheus e Jaeger e o painel
"Ingressos — visão geral" (`infra/grafana`). URLs: `urls.txt`.

## Subir tudo

```bash
docker compose up --build
```

As portas do host e os endereços de cada serviço, incluindo os `/docs` (Swagger
UI), os health checks, o painel do RabbitMQ e o console do Keycloak, estão em
[`urls.txt`](urls.txt). Todas as portas são configuráveis pelas variáveis
`PORTA_*` do compose.
