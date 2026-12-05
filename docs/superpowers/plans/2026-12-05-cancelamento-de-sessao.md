# Cancelamento de sessão: implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quando o catálogo cancela uma sessão, os ingressos dela viram `CANCELADO` na hora e os pagamentos `PAGO` são estornados e anunciados (`pagamento.estornado`), com aviso ao cliente nos dois casos.

**Architecture:** Abordagem "em paralelo": `pagamento` e `notificacao` assinam `sessao.cancelada` cada um com sua fila, e cada um guarda uma tabela `sessoes_canceladas` para tratar a corrida (pagamento/ingresso que chega depois do cancelamento). O estorno roda na varredura periódica já existente do `pagamento`; a `notificacao` assina também `pagamento.estornado` para avisar do estorno.

**Tech Stack:** Go (chi, gorm/pgx, amqp091-go, golang-migrate), PostgreSQL, RabbitMQ; front React/Vite + vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-cancelamento-de-sessao-design.md`

## Global Constraints

- Cada serviço é um módulo Go separado: `cd pagamento` ou `cd notificacao` antes de `go`/`make`.
- Núcleo (`internal/domain`, `internal/usecase`) não importa adaptadores/plataforma/pgx/amqp/gorm; `test/arquitetura_test.go` de cada serviço quebra `make test` se violar.
- Migrações qualificam todo objeto com o schema (`pagamento.`/`notificacao.`); toda `up` tem `down`.
- Comentários, mensagens, nomes de domínio em português; commits em inglês, Conventional Commits, direto na `master`, terminando com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Routing keys/filas exatas: `sessao.cancelada` → `pagamento.sessao-cancelada` e `notificacao.sessao-cancelada`; `pagamento.estornado` → `notificacao.pagamento-estornado`; DLQ de cada uma = `<fila>.dlq` na `cinema.eventos.dlx`.
- Fato novo: `evento: "PAGAMENTO_ESTORNADO"`, `versao: 1`, campos `ocorrido_em, transacao_id, reserva_id, usuario_id, valor_total, estornado_em, motivo, sessao_id?, poltronas_ids?`; `message_id` = id da transação.
- Status/motivos novos: `ESTORNADO`, `SESSAO_CANCELADA`; tipos de aviso: `EMISSAO` (padrão), `CANCELAMENTO`, `ESTORNO`.
- Fora do escopo: `estoque`, `catalogo`, `admin` não mudam.

## Review Focus

1. **Reentrega de `sessao.cancelada`** (commit feito, ack perdido): não pode repetir aviso de cancelamento nem cancelar de novo. Teste na Task 7 (`TestCancelarSessaoReentregueNaoRepeteAviso`).
2. **Duas réplicas do `pagamento` varrendo ao mesmo tempo**: a mesma transação não pode ser estornada duas vezes no adquirente. Teste na Task 4 (`TestEstornoReivindicadoPorOutraExecucaoNaoChamaAdquirente`) e integração na Task 5.
3. **`pagamento.estornado` chega antes de `pagamento.sucesso`** na notificação: o sucesso posterior não pode criar ingresso `VALIDO`. Teste na Task 8 (`TestEstornoAntesDoSucessoDeixaIngressoCancelado`).
4. **Cliente na página de pagamento quando a sessão cai**: escolher a forma depois do cancelamento deve dar mensagem clara (409 `sessao-cancelada`), não erro genérico. Testes nas Tasks 3 e 10.
5. **Ingresso já `UTILIZADO`**: cancelamento não o altera e não envia aviso de cancelamento; o estorno ainda avisa. Testes nas Tasks 7 e 8.

---

## Mapa de arquivos

**pagamento**
- `internal/domain/transacao/transacao.go` — `Estornado`, `MotivoSessaoCancelada`, `EstornadoEm`, `Estornar`.
- `internal/usecase/fatos.go` — `FatoPagamentoEstornado`, `RoutingKeyEstornado`.
- `internal/usecase/ports.go` — métodos novos do `Repositorio`; `Estorno`, `Adquirente.Estornar`.
- `internal/usecase/cancelar_sessao.go` (novo) — consumo de `sessao.cancelada`.
- `internal/usecase/processar_pagamento.go` — `EscolherForma` recusa sessão cancelada; `RegistrarIntencao.ExecutarCorpo`.
- `internal/usecase/varrer_cobrancas.go` — passo `estornarSessoesCanceladas`.
- `internal/adapter/adquirente/simulado/simulado.go` — `Estornar`.
- `internal/adapter/postgres/{modelos.go,transacoes.go,sessoes.go(novo)}`; `migrations/000005_estorno_sessao_cancelada.{up,down}.sql`.
- `internal/adapter/amqp/consumidor.go` — `Caso` vira interface.
- `internal/adapter/http/handlers.go`, `openapi/openapi.yaml` — 409 `sessao-cancelada`, enum `ESTORNADO`.
- `internal/platform/config/config.go`, `cmd/pagamento/main.go` — fila nova, segundo consumidor.

**notificacao**
- `internal/domain/aviso/aviso.go` — `Tipo`.
- `internal/usecase/ports.go`, `emitir_ingresso.go`, `cancelar_sessao.go` (novo), `registrar_estorno.go` (novo).
- `internal/adapter/postgres/{modelos.go,ingressos.go,avisos.go}`; `migrations/000004_cancelamento_e_tipo_de_aviso.{up,down}.sql`.
- `internal/adapter/notificador/simulado/simulado.go`.
- `internal/adapter/amqp/{consumidor.go,topologia.go}`, `internal/platform/config/config.go`, `cmd/notificacao/main.go`.

**front** — `src/api/tipos.ts`, `src/api/pagamento.ts`, `src/componentes/PaginaPagamento.tsx`.

**docs** — `README.md`, `CLAUDE.md`, `docs/chamadas-entre-aplicacoes.svg/.png`.

---

### Task 1: pagamento — domínio do estorno e fato `pagamento.estornado`

**Files:**
- Modify: `pagamento/internal/domain/transacao/transacao.go`, `pagamento/internal/usecase/fatos.go`
- Test: `pagamento/internal/domain/transacao/transacao_test.go`, `pagamento/internal/usecase/processar_pagamento_test.go`

**Interfaces:**
- Produces: `transacao.Estornado Status = "ESTORNADO"`; `transacao.MotivoSessaoCancelada Motivo = "SESSAO_CANCELADA"`; campo `Transacao.EstornadoEm *time.Time`; `func (t *Transacao) Estornar(agora time.Time) error`; `usecase.RoutingKeyEstornado = "pagamento.estornado"`; `usecase.FatoPagamentoEstornado` (campos da Global Constraints).

- [ ] **Step 1: Testes que falham**

```go
func TestEstornarSoAPartirDePago(t *testing.T) {
	tr := transacao.Nova("t1", "r1", "u1", "42.00", prazo, agora)
	_ = tr.EscolherForma(transacao.PIX, agora)
	_ = tr.Aprovar("sim-1", agora)
	tr.ResultadoAnunciado = true
	if err := tr.Estornar(depois); err != nil { t.Fatal(err) }
	// tr.Status == Estornado; tr.MotivoFalha == MotivoSessaoCancelada;
	// *tr.EstornadoEm == depois; tr.ResultadoAnunciado == false; tr.Status.Anunciavel() && tr.Status.Final()
}
func TestEstornarRecusaDemaisEstados(t *testing.T) // AguardandoForma, Processando, Recusado, Cancelado, PendenteVerificacao, Estornado → errors.Is(err, ErrTransicaoInvalida), status inalterado
```

Em `processar_pagamento_test.go`:

```go
func TestFatoEstornadoConformeContrato(t *testing.T)
// transação PAGO→ESTORNADO com SessaoID "s1", Poltronas ["A1"]; MontarFato devolve
// RoutingKey "pagamento.estornado", MessageID = t.ID e JSON com evento "PAGAMENTO_ESTORNADO",
// versao 1, valor_total "42.00" (número JSON), estornado_em e ocorrido_em = EstornadoEm RFC3339,
// motivo "SESSAO_CANCELADA", sessao_id "s1", poltronas_ids ["A1"]; sem sessão, os dois campos omitidos.
```

- [ ] **Step 2:** `cd pagamento && go test ./internal/domain/... ./internal/usecase/... -run 'Estorn'` → FAIL (não compila).
- [ ] **Step 3:** Implementar. `Anunciavel()` inclui `Estornado`. `Estornar` exige `t.Status == Pago`, senão `ErrTransicaoInvalida`. `MontarFato`: novo ramo para `Estornado` antes do ramo de falha.
- [ ] **Step 4:** `go test -race ./...` → PASS (os testes existentes de `MontarFato` continuam verdes).
- [ ] **Step 5:** Commit `feat(pagamento): add refunded state and pagamento.estornado fact`.

### Task 2: pagamento — migração e repositório

**Files:**
- Create: `pagamento/migrations/000005_estorno_sessao_cancelada.up.sql` / `.down.sql`, `pagamento/internal/adapter/postgres/sessoes.go`
- Modify: `pagamento/internal/adapter/postgres/{modelos.go,transacoes.go}`, `pagamento/internal/usecase/ports.go`
- Test: `pagamento/test/integration/estorno_test.go` (novo), `pagamento/test/integration/esquema_test.go`

**Interfaces:**
- Produces (no `usecase.Repositorio`):
  - `RegistrarSessaoCancelada(ctx, sessaoID string, agora time.Time) (canceladas []transacao.Transacao, err error)` — numa transação: `INSERT INTO pagamento.sessoes_canceladas ... ON CONFLICT DO NOTHING`; `UPDATE` das `AGUARDANDO_FORMA` da sessão para `CANCELADO`/`SESSAO_CANCELADA` com `RETURNING`.
  - `SessaoCancelada(ctx, sessaoID string) (bool, error)`
  - `PagasDeSessoesCanceladas(ctx, limite int) ([]transacao.Transacao, error)` — `status='PAGO' AND NOT estorno_emitido AND sessao_id IN (SELECT sessao_id FROM sessoes_canceladas)`, ordem `pago_em`.
  - `ReivindicarEstorno(ctx, id string, agora time.Time) (bool, error)` — `UPDATE ... SET estorno_emitido=true WHERE id=? AND status='PAGO' AND NOT estorno_emitido`.
  - `LiberarEstorno(ctx, id string, agora time.Time) error`
  - `ConcluirEstorno(ctx, t transacao.Transacao) error` — `WHERE id=? AND status='PAGO' AND estorno_emitido`; grava `status, motivo_falha, estornado_em, resultado_anunciado=false, atualizado_em`; 0 linhas → `usecase.ErrJaFinalizada`.
- `estadosAnunciaveis` passa a incluir `ESTORNADO`.

- [ ] **Step 1: Migração.** `up`: tabela `pagamento.sessoes_canceladas (sessao_id VARCHAR(36) PRIMARY KEY, cancelada_em TIMESTAMPTZ NOT NULL DEFAULT now())`; colunas `estornado_em TIMESTAMPTZ`, `estorno_emitido BOOLEAN NOT NULL DEFAULT FALSE`; recriar `status_valido` com a lista atual do banco + `ESTORNADO` (conferir a lista em `000002`) e `CHECK ((status = 'ESTORNADO') = (estornado_em IS NOT NULL))`; ajustar `pago_em_so_quando_pago` para `(status IN ('PAGO','ESTORNADO')) = (pago_em IS NOT NULL)`; `CREATE INDEX transacoes_por_sessao ON pagamento.transacoes_pagamento (sessao_id)`. `down` desfaz na ordem inversa e não apaga dados: com linhas `ESTORNADO` no banco ele falha ao recriar a CHECK antiga (comentar isso no arquivo).
- [ ] **Step 2: Testes de integração que falham** em `estorno_test.go` (padrão de `cobranca_test.go`):
  - `TestRegistrarSessaoCanceladaCancelaSoAguardandoForma` — semeia AGUARDANDO_FORMA, PROCESSANDO e PAGO da sessão `s1` + AGUARDANDO_FORMA de `s2`; só a primeira volta, com `CANCELADO`/`SESSAO_CANCELADA`; chamada repetida devolve lista vazia e `SessaoCancelada("s1") == true`.
  - `TestReivindicarEstornoSoUmaVez` — duas reivindicações seguidas: `true`, `false`; após `LiberarEstorno`, `true` de novo.
  - `TestConcluirEstornoEntraEmAnunciosPendentes` — PAGO anunciado → reivindica → `ConcluirEstorno` → aparece em `AnunciosPendentes`; `PagasDeSessoesCanceladas` não a lista mais.
  - Em `esquema_test.go`: a migração sobe e desce.
- [ ] **Step 3:** `make test-integration` → FAIL.
- [ ] **Step 4:** Implementar (linha `transacaoRow` com `EstornadoEm`, `EstornoEmitido`; `paraLinha/paraDominio`). Atualizar o `repoFalso` de `internal/usecase/dobras_test.go` com os métodos novos (comportamento em memória equivalente) para os testes de unidade compilarem.
- [ ] **Step 5:** `make test && make test-integration` → PASS.
- [ ] **Step 6:** Commit `feat(pagamento): persist cancelled sessions and refund claims`.

### Task 3: pagamento — consumir `sessao.cancelada` e recusar escolha de forma

**Files:**
- Create: `pagamento/internal/usecase/cancelar_sessao.go`, `pagamento/internal/usecase/cancelar_sessao_test.go`
- Modify: `pagamento/internal/usecase/processar_pagamento.go`, `pagamento/internal/domain/shared/errors.go` (ou `transacao.go`), `pagamento/internal/adapter/http/handlers.go`, `pagamento/internal/adapter/http/openapi/openapi.yaml`
- Test: `pagamento/internal/adapter/http/handlers_test.go`, `openapi_test.go`

**Interfaces:**
- Consumes: `Repositorio.RegistrarSessaoCancelada`, `Repositorio.SessaoCancelada` (Task 2).
- Produces: `type CancelarSessao struct{ Repo Repositorio; Relogio Relogio }` com `ExecutarCorpo(ctx context.Context, corpo []byte) (Desfecho, error)` — JSON ilegível ou sem `sessao_id` → `Quarentena`; erro do repositório → `Requeue`; senão `Confirmar`. `func (uc RegistrarIntencao) ExecutarCorpo(ctx, corpo []byte) (Desfecho, error)` — decodifica `Intencao` (ilegível → `Quarentena`) e chama `Executar`. `transacao.ErrSessaoCancelada`. Código HTTP `CodSessaoCancelada = "sessao-cancelada"` (409).

- [ ] **Step 1: Testes que falham**
  - `TestCancelarSessaoRegistraECancelaEsperas` — `{"sessao_id":"s1"}` → `Confirmar`; a transação AGUARDANDO_FORMA de `s1` no repo falso fica `CANCELADO`/`SESSAO_CANCELADA`.
  - `TestCancelarSessaoSemSessaoVaiParaQuarentena` — `{}` e `nao-json` → `Quarentena`.
  - `TestEscolherFormaEmSessaoCanceladaRecusa` — sessão `s1` cancelada, transação ainda AGUARDANDO_FORMA (cancelamento ainda não aplicado) → `errors.Is(err, transacao.ErrSessaoCancelada)`, `RegistrarEscolha` não chamado.
  - Handler: `POST /api/v1/pagamentos/reserva/{id}` com esse erro → 409, corpo com código `sessao-cancelada`.
  - OpenAPI: `ESTORNADO` no enum de status; resposta 409 documenta `sessao-cancelada`; `openapi_test.go` continua passando.
- [ ] **Step 2:** `go test -race ./internal/usecase/... ./internal/adapter/http/...` → FAIL.
- [ ] **Step 3:** Implementar. Em `EscolherForma.Executar`, depois de conferir o dono e antes de `t.EscolherForma`: se `t.SessaoID != ""` e `Repo.SessaoCancelada` → `ErrSessaoCancelada`.
- [ ] **Step 4:** `make test` → PASS.
- [ ] **Step 5:** Commit `feat(pagamento): cancel pending payments when a session is cancelled`.

### Task 4: pagamento — estorno na varredura

**Files:**
- Modify: `pagamento/internal/usecase/{ports.go,varrer_cobrancas.go}`, `pagamento/internal/adapter/adquirente/simulado/simulado.go`
- Test: `pagamento/internal/usecase/varrer_cobrancas_test.go` (novo ou existente), `pagamento/internal/adapter/adquirente/simulado/simulado_test.go`

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces: `type Estorno struct{ TransacaoID, CodigoGateway, ValorTotal string }`; `type ResultadoEstorno struct{ Codigo string }`; `Adquirente` ganha `Estornar(ctx context.Context, e Estorno) (ResultadoEstorno, error)`. `VarrerCobrancas` ganha campo `Adquirente Adquirente` e o passo `estornarSessoesCanceladas(ctx, lote) error`, executado depois de `cobrarAsEscolhidas` e antes de `republicarAnunciosPendentes`.

- [ ] **Step 1: Testes que falham**
  - `TestVarreduraEstornaPagasDeSessaoCancelada` — PAGO de `s1` (cancelada) → adquirente falso recebe 1 `Estornar` com o `CodigoTransacaoGateway`; transação `ESTORNADO`; publicador falso recebe `pagamento.estornado` na mesma varredura.
  - `TestFalhaNoEstornoLiberaParaProximaVarredura` — adquirente devolve erro → `LiberarEstorno` chamado, status segue `PAGO`, varredura não devolve erro (só registra); na varredura seguinte, com o adquirente ok, estorna.
  - `TestEstornoReivindicadoPorOutraExecucaoNaoChamaAdquirente` — `ReivindicarEstorno` devolve `false` → adquirente não é chamado.
  - `TestPagoDepoisDoCancelamentoEhEstornado` — transação PROCESSANDO de `s1` cancelada; a cobrança aprova (PAGO) na mesma varredura; a varredura seguinte estorna.
  - Simulado: `Estornar` devolve código `sim-est-<uuid>`; com `Indisponivel` devolve `ErrIndisponivel`.
- [ ] **Step 2:** `go test -race ./internal/...` → FAIL.
- [ ] **Step 3:** Implementar; `ConcluirEstorno` com `ErrJaFinalizada` → registra e segue. Wiring: `Adquirente` no `VarrerCobrancas` em `cmd/pagamento/main.go` (o mesmo `simulado.Adquirente`).
- [ ] **Step 4:** `make test` → PASS.
- [ ] **Step 5:** Commit `feat(pagamento): refund paid transactions of cancelled sessions`.

### Task 5: pagamento — fila `pagamento.sessao-cancelada` e wiring

**Files:**
- Modify: `pagamento/internal/adapter/amqp/consumidor.go`, `consumidor_test.go`, `pagamento/internal/platform/config/config.go` (+`config_test.go`), `pagamento/cmd/pagamento/main.go`, `pagamento/cmd/publicar/main.go` (alvo para publicar `sessao.cancelada` à mão), `pagamento/Makefile`
- Test: `pagamento/test/integration/estorno_test.go`

**Interfaces:**
- Consumes: `RegistrarIntencao.ExecutarCorpo`, `CancelarSessao.ExecutarCorpo` (Task 3).
- Produces: `amqp.Caso interface{ ExecutarCorpo(ctx context.Context, corpo []byte) (usecase.Desfecho, error) }`; `Consumidor.Caso Caso`. Config: `AMQPFilaSessaoCancelada` (`AMQP_FILA_SESSAO_CANCELADA`, padrão `pagamento.sessao-cancelada`) e `AMQPFilaSessaoCanceladaDLQ` (padrão `<fila>.dlq`).

- [ ] **Step 1:** Ajustar `consumidor_test.go` para o `Caso` interface (testes atuais seguem valendo) e adicionar `TestSessaoCanceladaIlegivelVaiParaQuarentena`.
- [ ] **Step 2:** Teste de integração `TestSessaoCanceladaPublicadaEstornaPagas` — sobe a topologia das duas filas, semeia PAGO de `s1`, publica `sessao.cancelada {"sessao_id":"s1"}`, espera (até 10 s) a mensagem `pagamento.estornado` numa fila de teste ligada à exchange; publica de novo o mesmo evento e confere que não chega um segundo `pagamento.estornado` em 3 s.
- [ ] **Step 3:** `make test` / `make test-integration` → FAIL.
- [ ] **Step 4:** Implementar: no `main`, segunda `Topologia` (binding `sessao.cancelada`) e segundo `Consumidor` em **canal próprio**; o canal de erros passa a ter capacidade 3. Alvo `make publicar-sessao-cancelada SESSAO=<id>`.
- [ ] **Step 5:** `make test && make lint && make test-integration` → PASS.
- [ ] **Step 6:** Commit `feat(pagamento): consume sessao.cancelada`.

### Task 6: notificacao — tipo de aviso e migração

**Files:**
- Create: `notificacao/migrations/000004_cancelamento_e_tipo_de_aviso.up.sql` / `.down.sql`
- Modify: `notificacao/internal/domain/aviso/aviso.go`, `notificacao/internal/usecase/{ports.go,emitir_ingresso.go}`, `notificacao/internal/adapter/notificador/simulado/simulado.go`, `notificacao/internal/adapter/postgres/{modelos.go,avisos.go}`
- Test: `notificacao/internal/domain/aviso/aviso_test.go`, `notificacao/internal/usecase/emitir_ingresso_test.go`, `notificacao/test/integration/aviso_test.go`

**Interfaces:**
- Produces: `aviso.Tipo` com `Emissao = "EMISSAO"`, `Cancelamento = "CANCELAMENTO"`, `Estorno = "ESTORNO"`; `NovoEnviado(id, ingressoID, usuarioID string, tipo Tipo, canal Canal, agora time.Time)` e `NovoFalho(id, ingressoID, usuarioID string, tipo Tipo, canal Canal, detalhes string, agora time.Time)`; `Registro.Tipo`. `Notificador.Avisar(ctx, ing ingresso.Ingresso, tipo aviso.Tipo) error`. `Avisos.ExisteDoTipo(ctx, ingressoID string, tipo aviso.Tipo) (bool, error)`. Helper interno `avisar(ctx, ing, tipo)` em `emitir_ingresso.go`, reutilizado pelas Tasks 7–8 (mover para `avisar.go` como função `avisar(ctx, deps, ing, tipo)` se ficar melhor).
- Migração: `sessoes_canceladas (sessao_id VARCHAR(36) PRIMARY KEY, cancelada_em TIMESTAMPTZ NOT NULL DEFAULT now())`; `CREATE INDEX ingressos_por_sessao ON notificacao.ingressos_emitidos (sessao_id)`; coluna `tipo VARCHAR(20) NOT NULL DEFAULT 'EMISSAO'` com `CHECK (tipo IN ('EMISSAO','CANCELAMENTO','ESTORNO'))` em `registros_notificacao`.

- [ ] **Step 1:** Testes que falham: emissão registra aviso com `Tipo == aviso.Emissao` e o notificador falso recebe `aviso.Emissao`; integração grava e lê `tipo`; `ExisteDoTipo` devolve `true` só para o tipo gravado.
- [ ] **Step 2:** `cd notificacao && make test` → FAIL.
- [ ] **Step 3:** Implementar e ajustar dublês (`dobras_test.go`).
- [ ] **Step 4:** `make test && make test-integration` → PASS.
- [ ] **Step 5:** Commit `feat(notificacao): add notice type and cancelled sessions table`.

### Task 7: notificacao — cancelar ingressos da sessão e emissão em sessão cancelada

**Files:**
- Create: `notificacao/internal/usecase/cancelar_sessao.go`, `cancelar_sessao_test.go`
- Modify: `notificacao/internal/usecase/{ports.go,emitir_ingresso.go}`, `notificacao/internal/adapter/postgres/ingressos.go`
- Test: `notificacao/internal/usecase/emitir_ingresso_test.go`, `notificacao/test/integration/cancelamento_test.go` (novo)

**Interfaces:**
- Consumes: Task 6.
- Produces (no `usecase.Ingressos`): `CancelarDaSessao(ctx, sessaoID string, agora time.Time) (cancelados []ingresso.Ingresso, err error)` — numa transação: insere em `sessoes_canceladas` (`ON CONFLICT DO NOTHING`) e `UPDATE ... SET status='CANCELADO' WHERE sessao_id=? AND status='VALIDO' RETURNING *`; `SessaoCancelada(ctx, sessaoID string) (bool, error)`. `type CancelarIngressosDaSessao struct{ Ingressos; Avisos; Notificador; PrazoAviso time.Duration; Relogio; IDs }` com `ExecutarCorpo(ctx, corpo []byte) (Desfecho, error)` (sem `sessao_id`/ilegível → `Quarentena`; erro de banco → `NovaTentativa`).

- [ ] **Step 1: Testes que falham**
  - `TestCancelarSessaoCancelaSoValidosEAvisa` — ingressos VALIDO e UTILIZADO de `s1`, VALIDO de `s2`: só o VALIDO de `s1` vira `CANCELADO`; 1 aviso `Cancelamento`.
  - `TestCancelarSessaoReentregueNaoRepeteAviso` — mesma mensagem duas vezes: total de avisos continua 1.
  - `TestEmissaoEmSessaoCanceladaNasceCancelado` — `s1` cancelada, anúncio de sucesso com `SessaoID: "s1"` → ingresso gravado com `Cancelado` e aviso `Cancelamento` (não `Emissao`).
  - Integração: `CancelarDaSessao` cancela só `VALIDO`, segunda chamada devolve vazio; validar na portaria um ingresso cancelado devolve veredito `nao_valido` (`ValidarIngresso`).
- [ ] **Step 2:** `make test` → FAIL.
- [ ] **Step 3:** Implementar. Em `EmitirIngresso.Executar`, antes de `CriarSeAusente`: se `a.SessaoID != ""` e `SessaoCancelada` → `novo, _ = novo.Cancelar()`; o aviso do ingresso recém-criado usa `Cancelamento` quando `atual.Status == Cancelado`.
- [ ] **Step 4:** `make test && make test-integration` → PASS.
- [ ] **Step 5:** Commit `feat(notificacao): cancel tickets of cancelled sessions`.

### Task 8: notificacao — registrar estorno

**Files:**
- Create: `notificacao/internal/usecase/registrar_estorno.go`, `registrar_estorno_test.go`
- Modify: `notificacao/internal/usecase/ports.go`, `notificacao/internal/adapter/postgres/ingressos.go`

**Interfaces:**
- Consumes: Tasks 6–7.
- Produces: `Ingressos.CancelarPorReserva(ctx, reservaID string) (ingresso.Ingresso, error)` (`UPDATE ... WHERE reserva_id=? AND status='VALIDO'`, devolve o ingresso atual em qualquer caso). `type RegistrarEstorno struct{ Ingressos; Avisos; Notificador; PrazoAviso; Assinador; Relogio; IDs }` com `ExecutarCorpo(ctx, corpo []byte) (Desfecho, error)`. Payload lido: `transacao_id, reserva_id, usuario_id, valor_total, sessao_id, poltronas_ids` (obrigatórios os três primeiros; senão `Quarentena`).

- [ ] **Step 1: Testes que falham**
  - `TestEstornoCancelaIngressoValidoEAvisa` — ingresso VALIDO da reserva → `CANCELADO`; 1 aviso `Estorno`.
  - `TestEstornoAntesDoSucessoDeixaIngressoCancelado` — sem ingresso: cria `CANCELADO` (com código assinado, sessão, poltronas, valor); em seguida `EmitirIngresso` com o mesmo `reserva_id` → `Confirmar`, ingresso continua `CANCELADO`, nenhum aviso `Emissao`.
  - `TestEstornoDeIngressoUtilizadoMantemStatusEAvisa` — UTILIZADO fica UTILIZADO; 1 aviso `Estorno`.
  - `TestEstornoReentregueNaoRepeteAviso` — `ExisteDoTipo(..., Estorno)` verdadeiro → não avisa de novo.
- [ ] **Step 2:** `make test` → FAIL.
- [ ] **Step 3:** Implementar: monta `ingresso.Novo(...)` + `Cancelar()`; `CriarSeAusente`; se não criado e `atual.Status == Valido` → `CancelarPorReserva`; aviso `Estorno` se `!ExisteDoTipo`.
- [ ] **Step 4:** `make test` → PASS.
- [ ] **Step 5:** Commit `feat(notificacao): handle pagamento.estornado`.

### Task 9: notificacao — três filas e wiring

**Files:**
- Modify: `notificacao/internal/adapter/amqp/{consumidor.go,consumidor_test.go}`, `notificacao/internal/platform/config/config.go` (+teste), `notificacao/cmd/notificacao/main.go`, `notificacao/cmd/publicar/main.go`, `notificacao/Makefile`
- Test: `notificacao/test/integration/cancelamento_test.go`

**Interfaces:**
- Consumes: `EmitirIngresso`, `CancelarIngressosDaSessao`, `RegistrarEstorno` (todos com `ExecutarCorpo`; adicionar `EmitirIngresso.ExecutarCorpo` usando `DecodificarAnuncio`).
- Produces: `amqp.Caso interface{ ExecutarCorpo(ctx context.Context, corpo []byte) (usecase.Desfecho, error) }`; `Consumidor.Caso Caso`; `Classificar` mapeia `Desfecho → Gesto` sem decodificar. Config: `AMQP_FILA_SESSAO_CANCELADA` (padrão `notificacao.sessao-cancelada`), `AMQP_FILA_PAGAMENTO_ESTORNADO` (padrão `notificacao.pagamento-estornado`), DLQs `<fila>.dlq`.

- [ ] **Step 1:** Ajustar testes do consumidor ao `Caso` interface; integração `TestSessaoCanceladaPublicadaCancelaIngresso` (publica `sessao.cancelada`, ingresso VALIDO de `s1` vira CANCELADO em até 10 s) e `TestEstornadoPublicadoCancelaIngresso`.
- [ ] **Step 2:** `make test` / `make test-integration` → FAIL.
- [ ] **Step 3:** Implementar: três `Topologia` (bindings `pagamento.sucesso`, `sessao.cancelada`, `pagamento.estornado`), três `Consumidor` **cada um com seu canal**, canal de erros com capacidade 4. Alvos `publicar-sessao-cancelada` e `publicar-estornado`.
- [ ] **Step 4:** `make test && make lint && make test-integration` → PASS.
- [ ] **Step 5:** Commit `feat(notificacao): consume sessao.cancelada and pagamento.estornado`.

### Task 10: front — sessão cancelada na página de pagamento

**Files:**
- Modify: `front/src/api/tipos.ts`, `front/src/api/pagamento.ts`, `front/src/componentes/PaginaPagamento.tsx`
- Test: `front/src/api/pagamento.test.ts`, `front/src/componentes/PaginaPagamento.test.tsx`

**Interfaces:**
- Produces: `StatusPagamento` inclui `'ESTORNADO'` (também em `FINAIS`); `export class SessaoCancelada extends Error` em `api/pagamento.ts`, lançada no 409 com código `sessao-cancelada`; fase nova `{ fase: 'sessao-cancelada'; estornado: boolean }`.

- [ ] **Step 1: Testes que falham**
  - `pagarReserva` com 409 `{"codigo":"sessao-cancelada"}` rejeita com `SessaoCancelada`.
  - Página: `pagar` rejeita com `SessaoCancelada` → mostra "Esta sessão foi cancelada." e o link para voltar; `pagar` resolve `'ESTORNADO'` → mostra "Esta sessão foi cancelada e o valor foi estornado."; `PAGO` seguido de ingresso com `status: 'CANCELADO'` → mesma mensagem do estorno, sem QR.
- [ ] **Step 2:** `cd front && npx vitest run src/api/pagamento.test.ts src/componentes/PaginaPagamento.test.tsx` → FAIL.
- [ ] **Step 3:** Implementar (conferir o nome do campo do código de erro no corpo que `pagamento.ts` já lê para `reserva-expirada`).
- [ ] **Step 4:** `npm run test && npm run lint && npm run build` → PASS.
- [ ] **Step 5:** Commit `feat(front): explain cancelled session on the payment page`.

### Task 11: documentação e verificação ponta a ponta

**Files:**
- Modify: `README.md`, `CLAUDE.md` (eventos: `pagamento.estornado`; quem consome `sessao.cancelada`), `pagamento/README.md` e `notificacao/README.md` se listarem filas, `docs/chamadas-entre-aplicacoes.svg` + `.png` (linhas novas na tabela do RabbitMQ: `sessao.cancelada → pagamento.sessao-cancelada → pagamento`, `→ notificacao.sessao-cancelada → notificacao`, `pagamento.estornado` publicado por `pagamento` → `notificacao.pagamento-estornado`; payload novo; status `ESTORNADO` não aparece nessa imagem) e `docs/fluxo-de-uso.svg` + `.png` (estados da transação com `ESTORNADO`; nota do passo 6 sobre cancelamento).

- [ ] **Step 1:** Atualizar os textos e regenerar os PNGs (`inkscape <svg> --export-type=png --export-dpi=192`); conferir visualmente que nada se sobrepõe.
- [ ] **Step 2: Ponta a ponta.** `cp .env.example .env` se faltar; `docker compose up --build -d`; comprar um ingresso pela loja (valor sem centavos especiais); cancelar a sessão no admin; em até ~10 s: Meus ingressos mostra `Cancelado`, `GET /api/v1/pagamentos/reserva/{id}` devolve `ESTORNADO`, Portaria devolve `nao_valido`, logs da `notificacao` mostram avisos `CANCELAMENTO` e `ESTORNO`. Registrar o resultado na mensagem final.
- [ ] **Step 3:** Commit `docs: document session cancellation flow`.
