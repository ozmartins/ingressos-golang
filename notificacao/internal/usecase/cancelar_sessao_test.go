package usecase

import (
	"context"
	"testing"

	"github.com/oseias/ingressos-golang/notificacao/internal/domain/aviso"
	"github.com/oseias/ingressos-golang/notificacao/internal/domain/ingresso"
)

func ingressoDaSessao(t *testing.T, id, reserva, sessao string, status ingresso.Status) ingresso.Ingresso {
	t.Helper()
	i, err := ingresso.Novo(id, reserva, usuario1, "CIN1."+id+".assinatura", instanteFixo)
	if err != nil {
		t.Fatal(err)
	}
	i.SessaoID = sessao
	switch status {
	case ingresso.Utilizado:
		i, _ = i.Utilizar(instanteFixo)
	case ingresso.Cancelado:
		i, _ = i.Cancelar()
	}
	return i
}

func cancelamento(repo *ingressosFalsos, avi *avisosFalsos, notif *notificadorFalso) CancelarIngressosDaSessao {
	return CancelarIngressosDaSessao{
		Ingressos: repo, Avisos: avi, Notificador: notif,
		Relogio: relogioFixo{}, IDs: &idsSequenciais{},
	}
}

func TestCancelarSessaoCancelaSoValidosEAvisa(t *testing.T) {
	repo, avi, notif := novosIngressos(), &avisosFalsos{}, &notificadorFalso{}
	repo.semear(ingressoDaSessao(t, "i-1", "r-1", "s1", ingresso.Valido))
	repo.semear(ingressoDaSessao(t, "i-2", "r-2", "s1", ingresso.Utilizado))
	repo.semear(ingressoDaSessao(t, "i-3", "r-3", "s2", ingresso.Valido))

	d, err := cancelamento(repo, avi, notif).ExecutarCorpo(context.Background(), []byte(`{"sessao_id":"s1"}`))
	if err != nil || d != Confirmar {
		t.Fatalf("esperava Confirmar sem erro, veio %v / %v", d, err)
	}
	if repo.porID["i-1"].Status != ingresso.Cancelado {
		t.Fatalf("i-1 devia estar CANCELADO: %s", repo.porID["i-1"].Status)
	}
	if repo.porID["i-2"].Status != ingresso.Utilizado || repo.porID["i-3"].Status != ingresso.Valido {
		t.Fatalf("só VALIDO da sessão cancelada muda: i-2=%s i-3=%s", repo.porID["i-2"].Status, repo.porID["i-3"].Status)
	}
	regs := avi.todos()
	if len(regs) != 1 || regs[0].IngressoID != "i-1" || regs[0].Tipo != aviso.Cancelamento {
		t.Fatalf("esperava 1 aviso CANCELAMENTO para i-1, veio %+v", regs)
	}
}

func TestCancelarSessaoReentregueNaoRepeteAviso(t *testing.T) {
	repo, avi, notif := novosIngressos(), &avisosFalsos{}, &notificadorFalso{}
	repo.semear(ingressoDaSessao(t, "i-1", "r-1", "s1", ingresso.Valido))
	uc := cancelamento(repo, avi, notif)
	for i := 0; i < 2; i++ {
		if d, err := uc.ExecutarCorpo(context.Background(), []byte(`{"sessao_id":"s1"}`)); d != Confirmar || err != nil {
			t.Fatalf("entrega %d: %v / %v", i+1, d, err)
		}
	}
	if n := len(avi.todos()); n != 1 {
		t.Fatalf("a reentrega repetiu o aviso: %d avisos", n)
	}
}

func TestCancelarSessaoSemSessaoVaiParaQuarentena(t *testing.T) {
	uc := cancelamento(novosIngressos(), &avisosFalsos{}, &notificadorFalso{})
	for _, corpo := range []string{`{}`, `{`} {
		if d, _ := uc.ExecutarCorpo(context.Background(), []byte(corpo)); d != Quarentena {
			t.Fatalf("%s: esperava Quarentena, veio %v", corpo, d)
		}
	}
}

func TestCancelarSessaoComBancoForaTentaDeNovo(t *testing.T) {
	repo := novosIngressos()
	repo.falharCancelar = true
	uc := cancelamento(repo, &avisosFalsos{}, &notificadorFalso{})
	if d, err := uc.ExecutarCorpo(context.Background(), []byte(`{"sessao_id":"s1"}`)); d != NovaTentativa || err == nil {
		t.Fatalf("esperava NovaTentativa com erro, veio %v / %v", d, err)
	}
}

func TestEmissaoEmSessaoCanceladaNasceCancelado(t *testing.T) {
	c := montar(t)
	const sessao = "5a1e0000-0000-4000-8000-000000000001"
	c.repo.sessoesCanceladas[sessao] = true
	a := anuncioValido()
	a.SessaoID = sessao

	if d, err := c.caso.Executar(context.Background(), a); err != nil || d != Confirmar {
		t.Fatalf("esperava Confirmar sem erro, veio %v / %v", d, err)
	}
	if got := c.repo.porReserva[reserva1]; got.Status != ingresso.Cancelado {
		t.Fatalf("ingresso de sessão cancelada devia nascer CANCELADO: %s", got.Status)
	}
	regs := c.avi.todos()
	if len(regs) != 1 || regs[0].Tipo != aviso.Cancelamento {
		t.Fatalf("esperava aviso CANCELAMENTO, veio %+v", regs)
	}
}
