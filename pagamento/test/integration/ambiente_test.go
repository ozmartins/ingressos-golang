//go:build integration

package integration

import (
	"context"
	"encoding/json"

	"os"
	"path/filepath"
	"sort"
	"testing"
	"time"

	"github.com/google/uuid"
	amqp091 "github.com/rabbitmq/amqp091-go"
	"github.com/testcontainers/testcontainers-go"
	tcpostgres "github.com/testcontainers/testcontainers-go/modules/postgres"
	tcrabbit "github.com/testcontainers/testcontainers-go/modules/rabbitmq"
	"github.com/testcontainers/testcontainers-go/wait"

	adaptamqp "github.com/oseias/ingressos-golang/pagamento/internal/adapter/amqp"
	"github.com/oseias/ingressos-golang/pagamento/internal/adapter/postgres"
	"github.com/oseias/ingressos-golang/pagamento/internal/domain/transacao"
	"github.com/oseias/ingressos-golang/pagamento/internal/usecase"
)

const (
	exchange               = "cinema.eventos"
	exchangeDLX            = "cinema.eventos.dlx"
	filaReserva            = "pagamento.reserva-criada"
	filaDLQ                = "pagamento.reserva-criada.dlq"
	filaEspiao             = "teste.espiao"
	filaSessaoCancelada    = "pagamento.sessao-cancelada"
	filaSessaoCanceladaDLQ = "pagamento.sessao-cancelada.dlq"
)

type ambiente struct {
	Banco   *postgres.Banco
	Repo    *postgres.Repositorio
	Conexao *amqp091.Connection
	Canal   *amqp091.Channel
	Publica *adaptamqp.Publicador
}

type relogioReal struct{}

func (relogioReal) Agora() time.Time { return time.Now().UTC() }

type idsReais struct{}

func (idsReais) Novo() string { return uuid.NewString() }

func subirAmbiente(t *testing.T) *ambiente {
	t.Helper()
	ctx := context.Background()

	pg, err := tcpostgres.Run(ctx, "postgres:16-alpine",
		tcpostgres.WithDatabase("pagamento"),
		tcpostgres.WithUsername("pagamento"),
		tcpostgres.WithPassword("pagamento"),
		testcontainers.WithWaitStrategy(
			wait.ForLog("database system is ready to accept connections").
				WithOccurrence(2).WithStartupTimeout(2*time.Minute)),
	)
	if err != nil {
		t.Fatalf("subir postgres: %v", err)
	}
	t.Cleanup(func() { _ = pg.Terminate(context.Background()) })

	dsn, err := pg.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		t.Fatal(err)
	}
	banco, err := postgres.Conectar(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(banco.Fechar)
	aplicarMigracao(t, banco)

	rmq, err := tcrabbit.Run(ctx, "rabbitmq:3.13-management-alpine")
	if err != nil {
		t.Fatalf("subir rabbitmq: %v", err)
	}
	t.Cleanup(func() { _ = rmq.Terminate(context.Background()) })

	url, err := rmq.AmqpURL(ctx)
	if err != nil {
		t.Fatal(err)
	}
	conexao, err := amqp091.Dial(url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = conexao.Close() })

	canal, err := conexao.Channel()
	if err != nil {
		t.Fatal(err)
	}

	topo := adaptamqp.Topologia{
		Exchange: exchange, ExchangeDLX: exchangeDLX,
		Fila: filaReserva, FilaDLQ: filaDLQ,
		Binding: "reserva.criada", LimiteEntregas: 3,
	}
	if err := topo.Declarar(canal); err != nil {
		t.Fatalf("declarar topologia: %v", err)
	}

	if _, err := canal.QueueDeclare(filaEspiao, true, false, false, false, nil); err != nil {
		t.Fatal(err)
	}
	topoSessao := adaptamqp.Topologia{
		Exchange: exchange, ExchangeDLX: exchangeDLX,
		Fila: filaSessaoCancelada, FilaDLQ: filaSessaoCanceladaDLQ,
		Binding: "sessao.cancelada", LimiteEntregas: 3,
	}
	if err := topoSessao.Declarar(canal); err != nil {
		t.Fatalf("declarar topologia de sessão cancelada: %v", err)
	}

	for _, rk := range []string{"pagamento.sucesso", "pagamento.falhou", "pagamento.estornado"} {
		if err := canal.QueueBind(filaEspiao, rk, exchange, false, nil); err != nil {
			t.Fatal(err)
		}
	}

	canalPub, err := conexao.Channel()
	if err != nil {
		t.Fatal(err)
	}
	pub, err := adaptamqp.NovoPublicador(canalPub, exchange)
	if err != nil {
		t.Fatal(err)
	}

	return &ambiente{
		Banco: banco, Repo: postgres.NovoRepositorio(banco.DB()),
		Conexao: conexao, Canal: canal, Publica: pub,
	}
}

// aplicarMigracao aplica, em ordem, todas as migrações "up" do serviço (como o
// golang-migrate faria), para o esquema do teste nunca ficar atrás do código.
func aplicarMigracao(t *testing.T, banco *postgres.Banco) {
	t.Helper()
	arquivos, err := filepath.Glob(filepath.Join("..", "..", "migrations", "*.up.sql"))
	if err != nil || len(arquivos) == 0 {
		t.Fatalf("listar migrações: %v (%d arquivos)", err, len(arquivos))
	}
	sort.Strings(arquivos)
	for _, arquivo := range arquivos {
		b, err := os.ReadFile(arquivo)
		if err != nil {
			t.Fatalf("ler migração %s: %v", arquivo, err)
		}
		if _, err := banco.SQL().ExecContext(context.Background(), string(b)); err != nil {
			t.Fatalf("aplicar migração %s: %v", arquivo, err)
		}
	}
}

func (a *ambiente) publicarIntencao(t *testing.T, i map[string]any) {
	t.Helper()
	corpo, err := json.Marshal(i)
	if err != nil {
		t.Fatal(err)
	}
	if err := a.Canal.PublishWithContext(context.Background(), exchange, "reserva.criada",
		false, false, amqp091.Publishing{
			ContentType: "application/json", DeliveryMode: amqp091.Persistent,
			MessageId: i["reserva_id"].(string), Body: corpo,
		}); err != nil {
		t.Fatal(err)
	}
}

func intencao(reservaID, valor string, expiraEm time.Duration) map[string]any {
	return map[string]any{
		"evento": "RESERVA_CRIADA", "versao": 1,
		"ocorrido_em":   time.Now().UTC().Format(time.RFC3339),
		"reserva_id":    reservaID,
		"sessao_id":     uuid.NewString(),
		"usuario_id":    uuid.NewString(),
		"poltronas_ids": []string{"A1", "A2"},
		"valor_total":   valor,
		"expira_em":     time.Now().UTC().Add(expiraEm).Format(time.RFC3339),
	}
}

func (a *ambiente) consumidorDe(t *testing.T, adq usecase.Adquirente, prefetch int) (*adaptamqp.Consumidor, context.CancelFunc) {
	t.Helper()
	canal, err := a.Conexao.Channel()
	if err != nil {
		t.Fatal(err)
	}
	c := &adaptamqp.Consumidor{
		Canal: canal, Fila: filaReserva, Prefetch: prefetch,
		Caso: usecase.RegistrarIntencao{Repo: a.Repo, Relogio: relogioReal{}, IDs: idsReais{}},

		EmAndamento: &adaptamqp.Medidor{},
	}
	ctx, cancelar := context.WithCancel(context.Background())
	go func() { _ = c.Consumir(ctx) }()

	varrer := usecase.VarrerCobrancas{
		Repo: a.Repo,
		Cobranca: usecase.ProcessarPagamento{
			Repo: a.Repo, Adquirente: adq, Publicador: a.Publica,
			Relogio: relogioReal{}, IDs: idsReais{},
			PrazoAdquirente: 2 * time.Second,
		},
		Relogio: relogioReal{},
	}
	go func() {
		tique := time.NewTicker(50 * time.Millisecond)
		defer tique.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-tique.C:
				a.escolherFormasPendentes(ctx)
				_ = varrer.Executar(ctx)
			}
		}
	}()
	return c, cancelar
}

func (a *ambiente) escolherFormasPendentes(ctx context.Context) {
	linhas, err := a.Banco.SQL().QueryContext(ctx,
		`SELECT reserva_id, usuario_id FROM transacoes_pagamento WHERE status = 'AGUARDANDO_FORMA'`)
	if err != nil {
		return
	}
	type pendente struct{ reserva, usuario string }
	var pendentes []pendente
	for linhas.Next() {
		var p pendente
		if err := linhas.Scan(&p.reserva, &p.usuario); err != nil {
			_ = linhas.Close()
			return
		}
		pendentes = append(pendentes, p)
	}
	_ = linhas.Close()

	escolher := usecase.EscolherForma{Repo: a.Repo, Relogio: relogioReal{}}
	for _, p := range pendentes {
		_, _ = escolher.Executar(ctx, p.reserva, p.usuario, transacao.PIX)
	}
}

func (a *ambiente) esperarStatus(t *testing.T, reservaID string, querido transacao.Status, prazo time.Duration) transacao.Transacao {
	t.Helper()
	limite := time.Now().Add(prazo)
	var ultima transacao.Transacao
	for time.Now().Before(limite) {
		tr, err := a.Repo.BuscarPorReserva(context.Background(), reservaID)
		if err == nil {
			ultima = tr
			if tr.Status == querido {
				return tr
			}
		}
		time.Sleep(100 * time.Millisecond)
	}
	t.Fatalf("transação de %s não chegou a %s em %s (última: %+v)", reservaID, querido, prazo, ultima)
	return ultima
}

func (a *ambiente) contarFila(t *testing.T, nome string) int {
	t.Helper()
	canal, err := a.Conexao.Channel()
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = canal.Close() }()
	q, err := canal.QueueDeclarePassive(nome, true, false, false, false, nil)
	if err != nil {
		t.Fatal(err)
	}
	return q.Messages
}

func (a *ambiente) fatosEspiados(t *testing.T) []map[string]any {
	t.Helper()
	canal, err := a.Conexao.Channel()
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = canal.Close() }()

	var fatos []map[string]any
	for {
		msg, ok, err := canal.Get(filaEspiao, true)
		if err != nil {
			t.Fatal(err)
		}
		if !ok {
			return fatos
		}
		var m map[string]any
		if err := json.Unmarshal(msg.Body, &m); err != nil {
			t.Fatal(err)
		}
		m["__routing_key"] = msg.RoutingKey
		fatos = append(fatos, m)
	}
}

type adquirenteControlado struct {
	resultado usecase.ResultadoCobranca
	erro      error
	demora    time.Duration
	cobrancas chan string
}

func novoAdquirente(res usecase.ResultadoCobranca) *adquirenteControlado {
	return &adquirenteControlado{resultado: res, cobrancas: make(chan string, 4096)}
}

func (a *adquirenteControlado) Cobrar(ctx context.Context, c usecase.Cobranca) (usecase.ResultadoCobranca, error) {
	a.cobrancas <- c.ReservaID
	if a.demora > 0 {
		select {
		case <-time.After(a.demora):
		case <-ctx.Done():
			return usecase.ResultadoCobranca{Desfecho: usecase.Indeterminada}, nil
		}
	}
	if a.erro != nil {
		return usecase.ResultadoCobranca{}, a.erro
	}
	return a.resultado, nil
}

func (a *adquirenteControlado) Estornar(context.Context, usecase.Estorno) (usecase.ResultadoEstorno, error) {
	return usecase.ResultadoEstorno{Codigo: "est-integr"}, nil
}

func (a *adquirenteControlado) total() int { return len(a.cobrancas) }
