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

	adaptamqp "github.com/oseias/ingressos-golang/notificacao/internal/adapter/amqp"
	"github.com/oseias/ingressos-golang/notificacao/internal/adapter/codigo"
	"github.com/oseias/ingressos-golang/notificacao/internal/adapter/notificador/simulado"
	"github.com/oseias/ingressos-golang/notificacao/internal/adapter/postgres"
	"github.com/oseias/ingressos-golang/notificacao/internal/adapter/sistema"
	"github.com/oseias/ingressos-golang/notificacao/internal/usecase"
)

const (
	exchange       = "cinema.eventos"
	exchangeDLX    = "cinema.eventos.dlx"
	fila           = "notificacao.pagamento-sucesso"
	filaDLQ        = "notificacao.pagamento-sucesso.dlq"
	segredoQR      = "segredo-de-teste-da-integracao"
	limiteEntregas = 3

	filaSessaoCancelada = "notificacao.sessao-cancelada"
	filaEstornado       = "notificacao.pagamento-estornado"
)

type ambiente struct {
	Banco     *postgres.Banco
	Ingressos postgres.Ingressos
	Avisos    postgres.Avisos
	Conexao   *amqp091.Connection
	Canal     *amqp091.Channel
	Assinador *codigo.Assinador
}

func subirAmbiente(t *testing.T) *ambiente {
	t.Helper()
	ctx := context.Background()

	pg, err := tcpostgres.Run(ctx, "postgres:16-alpine",
		tcpostgres.WithDatabase("notificacao"),
		tcpostgres.WithUsername("notificacao"),
		tcpostgres.WithPassword("notificacao"),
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
		Fila: fila, FilaDLQ: filaDLQ,
		Binding: "pagamento.sucesso", LimiteEntregas: limiteEntregas,
	}
	if err := topo.Declarar(canal); err != nil {
		t.Fatalf("declarar topologia: %v", err)
	}

	for fila, binding := range map[string]string{filaSessaoCancelada: "sessao.cancelada", filaEstornado: "pagamento.estornado"} {
		outra := adaptamqp.Topologia{
			Exchange: exchange, ExchangeDLX: exchangeDLX,
			Fila: fila, FilaDLQ: fila + ".dlq",
			Binding: binding, LimiteEntregas: limiteEntregas,
		}
		if err := outra.Declarar(canal); err != nil {
			t.Fatalf("declarar topologia de %s: %v", fila, err)
		}
	}

	assinador, err := codigo.NovoAssinador(segredoQR)
	if err != nil {
		t.Fatal(err)
	}

	return &ambiente{
		Banco: banco, Ingressos: postgres.Ingressos{DB: banco.DB()}, Avisos: postgres.Avisos{DB: banco.DB()},
		Conexao: conexao, Canal: canal, Assinador: assinador,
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

func (a *ambiente) caso(falharAviso bool) usecase.EmitirIngresso {
	return usecase.EmitirIngresso{
		Ingressos:   a.Ingressos,
		Avisos:      a.Avisos,
		Notificador: simulado.Notificador{Falhar: falharAviso},
		Assinador:   a.Assinador,
		Relogio:     sistema.Relogio{},
		IDs:         sistema.GeradorID{},
	}
}

func (a *ambiente) consumidor(t *testing.T, falharAviso bool) *adaptamqp.Consumidor {
	t.Helper()
	canal, err := a.Conexao.Channel()
	if err != nil {
		t.Fatal(err)
	}
	// O Close espera a resposta do broker e, às vezes, ela não chega (corrida com o
	// cancelamento do consumo pelo contexto): sem prazo, a suíte trava até o timeout.
	// A conexão é fechada logo depois na limpeza do ambiente, então desistir aqui é seguro.
	t.Cleanup(func() {
		feito := make(chan struct{})
		go func() { _ = canal.Close(); close(feito) }()
		select {
		case <-feito:
		case <-time.After(5 * time.Second):
			t.Log("canal AMQP não fechou em 5 s; seguindo com a limpeza")
		}
	})
	return &adaptamqp.Consumidor{
		Canal: canal, Fila: fila, Prefetch: 10,
		Caso:                  a.caso(falharAviso),
		EsperaAntesDeDevolver: 50 * time.Millisecond,
	}
}

func (a *ambiente) publicar(t *testing.T, reservaID, usuarioID string) {
	t.Helper()
	agora := time.Now().UTC().Format(time.RFC3339)
	corpo, err := json.Marshal(map[string]any{
		"evento": "PAGAMENTO_SUCESSO", "versao": 1, "ocorrido_em": agora,
		"transacao_id": uuid.NewString(), "reserva_id": reservaID,
		"usuario_id": usuarioID, "valor_total": 84.00, "pago_em": agora,
	})
	if err != nil {
		t.Fatal(err)
	}
	a.publicarCru(t, corpo)
}

func (a *ambiente) publicarCru(t *testing.T, corpo []byte) {
	t.Helper()
	ctx, cancelar := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancelar()
	if err := a.Canal.PublishWithContext(ctx, exchange, "pagamento.sucesso", false, false,
		amqp091.Publishing{ContentType: "application/json", Body: corpo}); err != nil {
		t.Fatalf("publicar: %v", err)
	}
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
		t.Fatalf("inspecionar fila %s: %v", nome, err)
	}
	return q.Messages
}

func esperar(t *testing.T, prazo time.Duration, mensagem string, cond func() bool) {
	t.Helper()
	limite := time.Now().Add(prazo)
	for time.Now().Before(limite) {
		if cond() {
			return
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatalf("prazo de %s esgotado esperando: %s", prazo, mensagem)
}

func (a *ambiente) contarIngressos(t *testing.T) int {
	t.Helper()
	var n int
	if err := a.Banco.SQL().QueryRowContext(context.Background(),
		`SELECT count(*) FROM ingressos_emitidos`).Scan(&n); err != nil {
		t.Fatalf("contar ingressos: %v", err)
	}
	return n
}

func TestSchemaProprio(t *testing.T) {
	a := subirAmbiente(t)
	ctx := context.Background()

	var searchPath string
	if err := a.Banco.SQL().QueryRowContext(ctx, `SELECT current_setting('search_path')`).Scan(&searchPath); err != nil {
		t.Fatalf("consultando search_path: %v", err)
	}
	if searchPath != postgres.Schema {
		t.Errorf("search_path = %q, esperado %q", searchPath, postgres.Schema)
	}

	for _, tabela := range []string{"ingressos_emitidos", "registros_notificacao"} {
		var emPublic *string
		if err := a.Banco.SQL().QueryRowContext(ctx, `SELECT to_regclass('public.'|| $1)::text`, tabela).Scan(&emPublic); err != nil {
			t.Fatalf("consultando public.%s: %v", tabela, err)
		}
		if emPublic != nil {
			t.Errorf("tabela %q existe em public (%s); deveria existir só em %s", tabela, *emPublic, postgres.Schema)
		}
	}
}
