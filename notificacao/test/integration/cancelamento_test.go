//go:build integration

package integration

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"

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
