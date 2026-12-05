//go:build integration

package integration

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/google/uuid"
	amqp091 "github.com/rabbitmq/amqp091-go"

	adaptamqp "github.com/oseias/ingressos-golang/pagamento/internal/adapter/amqp"

	"github.com/oseias/ingressos-golang/pagamento/internal/domain/transacao"
	"github.com/oseias/ingressos-golang/pagamento/internal/usecase"
)

// semear grava uma transação da sessão no estado pedido, pelo próprio repositório.
func (a *ambiente) semear(t *testing.T, sessaoID string, status transacao.Status) transacao.Transacao {
	t.Helper()
	agora := time.Now().UTC()
	tr := transacao.Nova(uuid.NewString(), uuid.NewString(), uuid.NewString(), "42.00", agora.Add(10*time.Minute), agora)
	tr.SessaoID = sessaoID
	if status != transacao.AguardandoForma {
		_ = tr.EscolherForma(transacao.PIX, agora)
	}
	if status == transacao.Pago {
		_ = tr.Aprovar("gw-"+tr.ID, agora)
		tr.ResultadoAnunciado = true
	}
	if _, _, err := a.Repo.CriarSeAusente(context.Background(), tr); err != nil {
		t.Fatalf("semear %s: %v", status, err)
	}
	return tr
}

func TestRegistrarSessaoCanceladaCancelaSoAguardandoForma(t *testing.T) {
	a := subirAmbiente(t)
	ctx := context.Background()
	s1, s2 := uuid.NewString(), uuid.NewString()
	esperando := a.semear(t, s1, transacao.AguardandoForma)
	a.semear(t, s1, transacao.Processando)
	a.semear(t, s1, transacao.Pago)
	outra := a.semear(t, s2, transacao.AguardandoForma)

	canceladas, err := a.Repo.RegistrarSessaoCancelada(ctx, s1, time.Now().UTC())
	if err != nil {
		t.Fatal(err)
	}
	if len(canceladas) != 1 || canceladas[0].ID != esperando.ID {
		t.Fatalf("esperava só %s cancelada, veio %+v", esperando.ID, canceladas)
	}
	if canceladas[0].Status != transacao.Cancelado || canceladas[0].MotivoFalha != transacao.MotivoSessaoCancelada {
		t.Fatalf("cancelamento mal gravado: %+v", canceladas[0])
	}
	if tr, _ := a.Repo.BuscarPorReserva(ctx, outra.ReservaID); tr.Status != transacao.AguardandoForma {
		t.Fatalf("transação de outra sessão foi tocada: %s", tr.Status)
	}

	deNovo, err := a.Repo.RegistrarSessaoCancelada(ctx, s1, time.Now().UTC())
	if err != nil || len(deNovo) != 0 {
		t.Fatalf("reentrega devia ser nula: %v / %+v", err, deNovo)
	}
	if ok, err := a.Repo.SessaoCancelada(ctx, s1); err != nil || !ok {
		t.Fatalf("sessão devia constar como cancelada: %v / %v", ok, err)
	}
	if ok, _ := a.Repo.SessaoCancelada(ctx, s2); ok {
		t.Fatal("s2 não foi cancelada")
	}
}

func TestReivindicarEstornoSoUmaVez(t *testing.T) {
	a := subirAmbiente(t)
	ctx := context.Background()
	paga := a.semear(t, uuid.NewString(), transacao.Pago)
	agora := time.Now().UTC()

	if ok, err := a.Repo.ReivindicarEstorno(ctx, paga.ID, agora); err != nil || !ok {
		t.Fatalf("primeira reivindicação devia ganhar: %v / %v", ok, err)
	}
	if ok, _ := a.Repo.ReivindicarEstorno(ctx, paga.ID, agora); ok {
		t.Fatal("segunda reivindicação não pode ganhar")
	}
	if err := a.Repo.LiberarEstorno(ctx, paga.ID, agora); err != nil {
		t.Fatal(err)
	}
	if ok, _ := a.Repo.ReivindicarEstorno(ctx, paga.ID, agora); !ok {
		t.Fatal("depois de liberar, a reivindicação devia ganhar de novo")
	}
}

func TestConcluirEstornoEntraEmAnunciosPendentes(t *testing.T) {
	a := subirAmbiente(t)
	ctx := context.Background()
	s1 := uuid.NewString()
	a.semear(t, s1, transacao.Pago)
	if _, err := a.Repo.RegistrarSessaoCancelada(ctx, s1, time.Now().UTC()); err != nil {
		t.Fatal(err)
	}

	pagas, err := a.Repo.PagasDeSessoesCanceladas(ctx, 10)
	if err != nil || len(pagas) != 1 {
		t.Fatalf("esperava 1 paga de sessão cancelada: %v / %+v", err, pagas)
	}
	tr := pagas[0]
	agora := time.Now().UTC()
	if ok, _ := a.Repo.ReivindicarEstorno(ctx, tr.ID, agora); !ok {
		t.Fatal("reivindicação devia ganhar")
	}
	if outras, _ := a.Repo.PagasDeSessoesCanceladas(ctx, 10); len(outras) != 0 {
		t.Fatalf("reivindicada não devia ser listada de novo: %+v", outras)
	}
	if err := tr.Estornar(agora); err != nil {
		t.Fatal(err)
	}
	if err := a.Repo.ConcluirEstorno(ctx, tr); err != nil {
		t.Fatal(err)
	}
	if err := a.Repo.ConcluirEstorno(ctx, tr); err == nil {
		t.Fatal("concluir duas vezes devia falhar")
	}

	pendentes, err := a.Repo.AnunciosPendentes(ctx, 10)
	if err != nil || len(pendentes) != 1 || pendentes[0].Status != transacao.Estornado {
		t.Fatalf("estornada devia aguardar anúncio: %v / %+v", err, pendentes)
	}
	if pendentes[0].EstornadoEm == nil || pendentes[0].MotivoFalha != transacao.MotivoSessaoCancelada {
		t.Fatalf("estorno mal gravado: %+v", pendentes[0])
	}
	if err := a.Repo.MarcarAnunciado(ctx, tr.ID, agora); err != nil {
		t.Fatal(err)
	}
	if p, _ := a.Repo.AnunciosPendentes(ctx, 10); len(p) != 0 {
		t.Fatalf("depois de anunciada não devia ficar pendente: %+v", p)
	}
}

func TestMigracaoDoEstornoDesceESobe(t *testing.T) {
	a := subirAmbiente(t)
	ctx := context.Background()
	for _, nome := range []string{"000005_estorno_sessao_cancelada.down.sql", "000005_estorno_sessao_cancelada.up.sql"} {
		b, err := os.ReadFile(filepath.Join("..", "..", "migrations", nome))
		if err != nil {
			t.Fatal(err)
		}
		if _, err := a.Banco.SQL().ExecContext(ctx, string(b)); err != nil {
			t.Fatalf("%s: %v", nome, err)
		}
	}
}

func (a *ambiente) consumidorDeSessaoCancelada(t *testing.T) context.CancelFunc {
	t.Helper()
	canal, err := a.Conexao.Channel()
	if err != nil {
		t.Fatal(err)
	}
	c := &adaptamqp.Consumidor{
		Canal: canal, Fila: filaSessaoCancelada, Prefetch: 2,
		Caso: usecase.CancelarSessao{Repo: a.Repo, Relogio: relogioReal{}},
	}
	ctx, cancelar := context.WithCancel(context.Background())
	go func() { _ = c.Consumir(ctx) }()
	return cancelar
}

func (a *ambiente) publicarSessaoCancelada(t *testing.T, sessaoID string) {
	t.Helper()
	corpo, _ := json.Marshal(map[string]any{"evento": "SESSAO_CANCELADA", "versao": 1, "sessao_id": sessaoID})
	if err := a.Canal.PublishWithContext(context.Background(), exchange, "sessao.cancelada", false, false,
		amqp091.Publishing{ContentType: "application/json", DeliveryMode: amqp091.Persistent,
			MessageId: "sessao-" + sessaoID, Body: corpo}); err != nil {
		t.Fatal(err)
	}
}

func TestSessaoCanceladaPublicadaEstornaPagas(t *testing.T) {
	a := subirAmbiente(t)
	_, parar := a.consumidorDe(t, novoAdquirente(usecase.ResultadoCobranca{Desfecho: usecase.Aprovada}), 2)
	defer parar()
	defer a.consumidorDeSessaoCancelada(t)()

	s1 := uuid.NewString()
	paga := a.semear(t, s1, transacao.Pago)
	a.publicarSessaoCancelada(t, s1)
	a.esperarStatus(t, paga.ReservaID, transacao.Estornado, 10*time.Second)

	var estornos int
	limite := time.Now().Add(5 * time.Second)
	for time.Now().Before(limite) && estornos == 0 {
		for _, f := range a.fatosEspiados(t) {
			if f["__routing_key"] == "pagamento.estornado" && f["reserva_id"] == paga.ReservaID {
				estornos++
			}
		}
		time.Sleep(100 * time.Millisecond)
	}
	if estornos != 1 {
		t.Fatalf("esperava 1 pagamento.estornado, veio %d", estornos)
	}

	a.publicarSessaoCancelada(t, s1)
	time.Sleep(3 * time.Second)
	for _, f := range a.fatosEspiados(t) {
		if f["__routing_key"] == "pagamento.estornado" {
			t.Fatalf("reentrega de sessao.cancelada gerou outro estorno: %v", f)
		}
	}
}
