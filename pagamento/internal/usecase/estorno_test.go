package usecase

import (
	"context"
	"testing"

	"github.com/oseias/ingressos-golang/pagamento/internal/domain/transacao"
)

// pagaDaSessao semeia uma transação paga (e já anunciada) da sessão.
func pagaDaSessao(repo *repoFalso, id, reserva, sessao string) transacao.Transacao {
	tr := transacao.Nova(id, reserva, "u-1", "42.00", prazoOK, instante)
	tr.SessaoID = sessao
	_ = tr.EscolherForma(transacao.PIX, instante)
	_ = tr.Aprovar("gw-"+id, instante)
	tr.ResultadoAnunciado = true
	repo.semear(tr)
	return tr
}

func varreduraDe(res ResultadoCobranca) (VarrerCobrancas, *repoFalso, *adquirenteFalso, *publicadorFalso) {
	uc, repo, adq, pub := cenario(res)
	return VarrerCobrancas{Repo: repo, Cobranca: uc, Relogio: uc.Relogio}, repo, adq, pub
}

func TestVarreduraEstornaPagasDeSessaoCancelada(t *testing.T) {
	v, repo, adq, pub := varreduraDe(ResultadoCobranca{Desfecho: Aprovada})
	pagaDaSessao(repo, "t-1", "r-1", "s1")
	pagaDaSessao(repo, "t-2", "r-2", "s2")
	repo.sessoesCanceladas["s1"] = true

	if err := v.Executar(context.Background()); err != nil {
		t.Fatal(err)
	}
	if len(adq.Estornos) != 1 || adq.Estornos[0].TransacaoID != "t-1" || adq.Estornos[0].CodigoGateway != "gw-t-1" || adq.Estornos[0].ValorTotal != "42.00" {
		t.Fatalf("esperava 1 estorno de t-1, veio %+v", adq.Estornos)
	}
	if tr := repo.porReserva["r-1"]; tr.Status != transacao.Estornado || !tr.ResultadoAnunciado {
		t.Fatalf("t-1 devia estar estornada e anunciada: %s / %v", tr.Status, tr.ResultadoAnunciado)
	}
	if tr := repo.porReserva["r-2"]; tr.Status != transacao.Pago {
		t.Fatalf("t-2 é de outra sessão: %s", tr.Status)
	}
	if rotas := pub.rotas(); len(rotas) != 1 || rotas[0] != "pagamento.estornado" {
		t.Fatalf("esperava só pagamento.estornado, veio %v", rotas)
	}
}

func TestFalhaNoEstornoLiberaParaProximaVarredura(t *testing.T) {
	v, repo, adq, _ := varreduraDe(ResultadoCobranca{Desfecho: Aprovada})
	pagaDaSessao(repo, "t-1", "r-1", "s1")
	repo.sessoesCanceladas["s1"] = true
	adq.erroEstorno = errInfra

	if err := v.Executar(context.Background()); err != nil {
		t.Fatalf("falha num estorno não pode derrubar a varredura: %v", err)
	}
	if tr := repo.porReserva["r-1"]; tr.Status != transacao.Pago || repo.Liberacoes != 1 {
		t.Fatalf("esperava PAGO e reivindicação liberada: %s / %d", tr.Status, repo.Liberacoes)
	}

	adq.erroEstorno = nil
	if err := v.Executar(context.Background()); err != nil {
		t.Fatal(err)
	}
	if tr := repo.porReserva["r-1"]; tr.Status != transacao.Estornado {
		t.Fatalf("a varredura seguinte devia estornar: %s", tr.Status)
	}
}

func TestEstornoReivindicadoPorOutraExecucaoNaoChamaAdquirente(t *testing.T) {
	v, repo, adq, _ := varreduraDe(ResultadoCobranca{Desfecho: Aprovada})
	tr := pagaDaSessao(repo, "t-1", "r-1", "s1")
	repo.sessoesCanceladas["s1"] = true
	ganhou, _ := repo.ReivindicarEstorno(context.Background(), tr.ID, instante)
	if !ganhou {
		t.Fatal("preparo: a outra execução devia ganhar a reivindicação")
	}
	// A listagem já exclui as reivindicadas; aqui a corrida é perdida entre listar e reivindicar.
	if err := v.estornar(context.Background(), tr); err != nil {
		t.Fatal(err)
	}
	if len(adq.Estornos) != 0 {
		t.Fatalf("o adquirente não podia ser chamado: %+v", adq.Estornos)
	}
}

func TestPagoDepoisDoCancelamentoEhEstornado(t *testing.T) {
	v, repo, _, pub := varreduraDe(ResultadoCobranca{Desfecho: Aprovada, Codigo: "gw-1"})
	tr := transacao.Nova("t-1", "r-1", "u-1", "42.00", prazoOK, instante)
	tr.SessaoID = "s1"
	_ = tr.EscolherForma(transacao.PIX, instante)
	repo.semear(tr)
	repo.sessoesCanceladas["s1"] = true

	for i := 0; i < 2; i++ {
		if err := v.Executar(context.Background()); err != nil {
			t.Fatal(err)
		}
	}
	if got := repo.porReserva["r-1"]; got.Status != transacao.Estornado {
		t.Fatalf("cobrança aprovada depois do cancelamento devia ser estornada: %s", got.Status)
	}
	if rotas := pub.rotas(); len(rotas) != 2 || rotas[0] != "pagamento.sucesso" || rotas[1] != "pagamento.estornado" {
		t.Fatalf("esperava sucesso e depois estornado, veio %v", rotas)
	}
}
