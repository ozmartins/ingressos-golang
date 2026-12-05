//go:build integration

package integration

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/google/uuid"
	amqp091 "github.com/rabbitmq/amqp091-go"

	adaptamqp "github.com/oseias/ingressos-golang/notificacao/internal/adapter/amqp"
	"github.com/oseias/ingressos-golang/notificacao/internal/adapter/notificador/simulado"

	"github.com/oseias/ingressos-golang/notificacao/internal/adapter/sistema"
	"github.com/oseias/ingressos-golang/notificacao/internal/domain/ingresso"
	"github.com/oseias/ingressos-golang/notificacao/internal/usecase"
)

func (a *ambiente) semearIngresso(t *testing.T, sessaoID string) ingresso.Ingresso {
	t.Helper()
	id := uuid.NewString()
	i, err := ingresso.Novo(id, uuid.NewString(), uuid.NewString(), a.Assinador.Gerar(id), time.Now().UTC())
	if err != nil {
		t.Fatal(err)
	}
	i.SessaoID = sessaoID
	if _, _, err := a.Ingressos.CriarSeAusente(context.Background(), i); err != nil {
		t.Fatal(err)
	}
	return i
}

func TestCancelarDaSessaoCancelaSoValidos(t *testing.T) {
	a := subirAmbiente(t)
	ctx := context.Background()
	s1 := uuid.NewString()
	valido := a.semearIngresso(t, s1)
	usado := a.semearIngresso(t, s1)
	if ok, err := a.Ingressos.Utilizar(ctx, usado.ID, time.Now().UTC()); err != nil || !ok {
		t.Fatalf("preparo: %v / %v", ok, err)
	}
	outra := a.semearIngresso(t, uuid.NewString())

	cancelados, err := a.Ingressos.CancelarDaSessao(ctx, s1, time.Now().UTC())
	if err != nil {
		t.Fatal(err)
	}
	if len(cancelados) != 1 || cancelados[0].ID != valido.ID || cancelados[0].Status != ingresso.Cancelado {
		t.Fatalf("esperava só %s cancelado, veio %+v", valido.ID, cancelados)
	}
	if i, _ := a.Ingressos.BuscarPorID(ctx, usado.ID); i.Status != ingresso.Utilizado {
		t.Fatalf("UTILIZADO não pode mudar: %s", i.Status)
	}
	if i, _ := a.Ingressos.BuscarPorID(ctx, outra.ID); i.Status != ingresso.Valido {
		t.Fatalf("ingresso de outra sessão mudou: %s", i.Status)
	}
	if deNovo, err := a.Ingressos.CancelarDaSessao(ctx, s1, time.Now().UTC()); err != nil || len(deNovo) != 0 {
		t.Fatalf("reentrega devia ser nula: %v / %+v", err, deNovo)
	}
	if ok, err := a.Ingressos.SessaoCancelada(ctx, s1); err != nil || !ok {
		t.Fatalf("sessão devia constar como cancelada: %v / %v", ok, err)
	}

	r, err := usecase.ValidarIngresso{Ingressos: a.Ingressos, Assinador: a.Assinador, Relogio: sistema.Relogio{}}.
		Executar(ctx, valido.CodigoQR)
	if err != nil || r.Veredito != usecase.NaoValido {
		t.Fatalf("portaria devia responder nao_valido para ingresso cancelado: %v / %v", r.Veredito, err)
	}
}

func TestCancelarPorReservaSoMudaValido(t *testing.T) {
	a := subirAmbiente(t)
	ctx := context.Background()
	valido := a.semearIngresso(t, uuid.NewString())
	got, err := a.Ingressos.CancelarPorReserva(ctx, valido.ReservaID)
	if err != nil || got.Status != ingresso.Cancelado || got.ID != valido.ID {
		t.Fatalf("esperava o ingresso cancelado: %+v / %v", got, err)
	}

	usado := a.semearIngresso(t, uuid.NewString())
	if _, err := a.Ingressos.Utilizar(ctx, usado.ID, time.Now().UTC()); err != nil {
		t.Fatal(err)
	}
	if got, err := a.Ingressos.CancelarPorReserva(ctx, usado.ReservaID); err != nil || got.Status != ingresso.Utilizado {
		t.Fatalf("UTILIZADO não muda: %+v / %v", got, err)
	}
}

// consumir liga um consumidor do caso à fila, com canal próprio, até o fim do teste.
func (a *ambiente) consumir(t *testing.T, fila string, caso adaptamqp.Caso) {
	t.Helper()
	canal, err := a.Conexao.Channel()
	if err != nil {
		t.Fatal(err)
	}
	ctx, parar := context.WithCancel(context.Background())
	t.Cleanup(parar)
	c := &adaptamqp.Consumidor{Canal: canal, Fila: fila, Prefetch: 4, Caso: caso, EsperaAntesDeDevolver: 50 * time.Millisecond}
	go func() { _ = c.Consumir(ctx) }()
}

func (a *ambiente) publicarEm(t *testing.T, routingKey string, v map[string]any) {
	t.Helper()
	corpo, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancelar := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancelar()
	if err := a.Canal.PublishWithContext(ctx, exchange, routingKey, false, false,
		amqp091.Publishing{ContentType: "application/json", Body: corpo}); err != nil {
		t.Fatal(err)
	}
}

func (a *ambiente) statusDe(id string) ingresso.Status {
	i, err := a.Ingressos.BuscarPorID(context.Background(), id)
	if err != nil {
		return ""
	}
	return i.Status
}

func TestSessaoCanceladaPublicadaCancelaIngresso(t *testing.T) {
	a := subirAmbiente(t)
	a.consumir(t, filaSessaoCancelada, usecase.CancelarIngressosDaSessao{
		Ingressos: a.Ingressos, Avisos: a.Avisos, Notificador: simulado.Notificador{},
		Relogio: sistema.Relogio{}, IDs: sistema.GeradorID{},
	})
	s1 := uuid.NewString()
	ing := a.semearIngresso(t, s1)
	a.publicarEm(t, "sessao.cancelada", map[string]any{"evento": "SESSAO_CANCELADA", "versao": 1, "sessao_id": s1})
	esperar(t, 10*time.Second, "o ingresso ser cancelado", func() bool { return a.statusDe(ing.ID) == ingresso.Cancelado })
}

func TestEstornadoPublicadoCancelaIngresso(t *testing.T) {
	a := subirAmbiente(t)
	a.consumir(t, filaEstornado, usecase.RegistrarEstorno{
		Ingressos: a.Ingressos, Avisos: a.Avisos, Notificador: simulado.Notificador{},
		Assinador: a.Assinador, Relogio: sistema.Relogio{}, IDs: sistema.GeradorID{},
	})
	ing := a.semearIngresso(t, uuid.NewString())
	agora := time.Now().UTC().Format(time.RFC3339)
	a.publicarEm(t, "pagamento.estornado", map[string]any{
		"evento": "PAGAMENTO_ESTORNADO", "versao": 1, "ocorrido_em": agora,
		"transacao_id": uuid.NewString(), "reserva_id": ing.ReservaID, "usuario_id": ing.UsuarioID,
		"valor_total": 42.00, "estornado_em": agora, "motivo": "SESSAO_CANCELADA",
	})
	esperar(t, 10*time.Second, "o ingresso ser cancelado pelo estorno", func() bool { return a.statusDe(ing.ID) == ingresso.Cancelado })
}
