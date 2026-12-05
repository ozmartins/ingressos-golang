package usecase

import (
	"context"
	"errors"
	"testing"

	"github.com/oseias/ingressos-golang/pagamento/internal/domain/transacao"
)

func TestCancelarSessaoRegistraECancelaEsperas(t *testing.T) {
	repo := novoRepo()
	esperando := transacao.Nova("t-1", "r-1", "u-1", "42.00", prazoOK, instante)
	esperando.SessaoID = "s1"
	repo.semear(esperando)
	uc := CancelarSessao{Repo: repo, Relogio: relogioFixo{instante}}

	d, err := uc.ExecutarCorpo(context.Background(), []byte(`{"evento":"SESSAO_CANCELADA","sessao_id":"s1"}`))
	if err != nil || d != Confirmar {
		t.Fatalf("esperava Confirmar sem erro, veio %v / %v", d, err)
	}
	tr := repo.porReserva["r-1"]
	if tr.Status != transacao.Cancelado || tr.MotivoFalha != transacao.MotivoSessaoCancelada {
		t.Fatalf("espera não foi cancelada: %s/%s", tr.Status, tr.MotivoFalha)
	}
	if !repo.sessoesCanceladas["s1"] {
		t.Fatal("sessão não foi registrada como cancelada")
	}
}

func TestCancelarSessaoSemSessaoVaiParaQuarentena(t *testing.T) {
	uc := CancelarSessao{Repo: novoRepo(), Relogio: relogioFixo{instante}}
	for _, corpo := range []string{`{}`, `nao-json`} {
		if d, _ := uc.ExecutarCorpo(context.Background(), []byte(corpo)); d != Quarentena {
			t.Fatalf("%s: esperava Quarentena, veio %v", corpo, d)
		}
	}
}

func TestCancelarSessaoComBancoForaDevolveAFila(t *testing.T) {
	repo := novoRepo()
	repo.erroSessao = errInfra
	uc := CancelarSessao{Repo: repo, Relogio: relogioFixo{instante}}
	if d, err := uc.ExecutarCorpo(context.Background(), []byte(`{"sessao_id":"s1"}`)); d != Requeue || err == nil {
		t.Fatalf("esperava Requeue com erro, veio %v / %v", d, err)
	}
}

func TestEscolherFormaEmSessaoCanceladaRecusa(t *testing.T) {
	repo := novoRepo()
	tr := transacao.Nova("t-1", "r-1", "u-1", "42.00", prazoOK, instante)
	tr.SessaoID = "s1"
	repo.semear(tr)
	repo.sessoesCanceladas["s1"] = true

	_, err := EscolherForma{Repo: repo, Relogio: relogioFixo{instante}}.Executar(context.Background(), "r-1", "u-1", transacao.PIX)
	if !errors.Is(err, transacao.ErrSessaoCancelada) {
		t.Fatalf("esperava ErrSessaoCancelada, veio %v", err)
	}
	if repo.Escolhas != 0 {
		t.Fatal("a escolha não podia ser registrada")
	}
}

func TestRegistrarIntencaoExecutarCorpoIlegivelVaiParaQuarentena(t *testing.T) {
	uc := RegistrarIntencao{Repo: novoRepo(), Relogio: relogioFixo{instante}, IDs: idsFixos{"t-1"}}
	if d, _ := uc.ExecutarCorpo(context.Background(), []byte(`{`)); d != Quarentena {
		t.Fatalf("esperava Quarentena, veio %v", d)
	}
}
