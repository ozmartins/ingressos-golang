package usecase

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/oseias/ingressos-golang/notificacao/internal/domain/aviso"
	"github.com/oseias/ingressos-golang/notificacao/internal/domain/ingresso"
)

const sessaoEstorno = "5a1e0000-0000-4000-8000-0000000000aa"

func corpoEstorno(t *testing.T) []byte {
	t.Helper()
	b, err := json.Marshal(map[string]any{
		"evento": "PAGAMENTO_ESTORNADO", "versao": 1, "ocorrido_em": pagoEm1,
		"transacao_id": trans1, "reserva_id": reserva1, "usuario_id": usuario1,
		"valor_total": json.Number("42.00"), "estornado_em": pagoEm1, "motivo": "SESSAO_CANCELADA",
		"sessao_id": sessaoEstorno, "poltronas_ids": []string{"A1"},
	})
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func estorno(c cenario) RegistrarEstorno {
	return RegistrarEstorno{
		Ingressos: c.repo, Avisos: c.avi, Notificador: c.notif,
		Assinador: assinadorFalso{}, Relogio: relogioFixo{}, IDs: &idsSequenciais{},
	}
}

func avisosDoTipo(regs []aviso.Registro, tipo aviso.Tipo) int {
	n := 0
	for _, r := range regs {
		if r.Tipo == tipo {
			n++
		}
	}
	return n
}

func TestEstornoCancelaIngressoValidoEAvisa(t *testing.T) {
	c := montar(t)
	c.repo.semear(ingressoDaSessao(t, "i-1", reserva1, sessaoEstorno, ingresso.Valido))

	if d, err := estorno(c).ExecutarCorpo(context.Background(), corpoEstorno(t)); d != Confirmar || err != nil {
		t.Fatalf("esperava Confirmar sem erro, veio %v / %v", d, err)
	}
	if got := c.repo.porReserva[reserva1]; got.Status != ingresso.Cancelado {
		t.Fatalf("ingresso devia ficar CANCELADO: %s", got.Status)
	}
	if n := avisosDoTipo(c.avi.todos(), aviso.Estorno); n != 1 {
		t.Fatalf("esperava 1 aviso ESTORNO, veio %d", n)
	}
}

func TestEstornoAntesDoSucessoDeixaIngressoCancelado(t *testing.T) {
	c := montar(t)
	if d, err := estorno(c).ExecutarCorpo(context.Background(), corpoEstorno(t)); d != Confirmar || err != nil {
		t.Fatalf("esperava Confirmar sem erro, veio %v / %v", d, err)
	}
	criado, ok := c.repo.porReserva[reserva1]
	if !ok || criado.Status != ingresso.Cancelado || criado.CodigoQR == "" ||
		criado.SessaoID != sessaoEstorno || criado.ValorTotal != "42.00" || len(criado.Poltronas) != 1 {
		t.Fatalf("estorno sem ingresso devia criá-lo CANCELADO com os dados do payload: %+v", criado)
	}

	d, err := c.caso.Executar(context.Background(), anuncioValido())
	if d != Confirmar || err != nil {
		t.Fatalf("sucesso atrasado devia ser confirmado: %v / %v", d, err)
	}
	if got := c.repo.porReserva[reserva1]; got.Status != ingresso.Cancelado {
		t.Fatalf("sucesso atrasado não pode reativar o ingresso: %s", got.Status)
	}
	if n := avisosDoTipo(c.avi.todos(), aviso.Emissao); n != 0 {
		t.Fatalf("não pode haver aviso de emissão: %d", n)
	}
}

func TestEstornoDeIngressoUtilizadoMantemStatusEAvisa(t *testing.T) {
	c := montar(t)
	c.repo.semear(ingressoDaSessao(t, "i-1", reserva1, sessaoEstorno, ingresso.Utilizado))
	if d, err := estorno(c).ExecutarCorpo(context.Background(), corpoEstorno(t)); d != Confirmar || err != nil {
		t.Fatalf("esperava Confirmar sem erro, veio %v / %v", d, err)
	}
	if got := c.repo.porReserva[reserva1]; got.Status != ingresso.Utilizado {
		t.Fatalf("UTILIZADO não muda: %s", got.Status)
	}
	if n := avisosDoTipo(c.avi.todos(), aviso.Estorno); n != 1 {
		t.Fatalf("esperava 1 aviso ESTORNO, veio %d", n)
	}
}

func TestEstornoReentregueNaoRepeteAviso(t *testing.T) {
	c := montar(t)
	c.repo.semear(ingressoDaSessao(t, "i-1", reserva1, sessaoEstorno, ingresso.Valido))
	uc := estorno(c)
	for i := 0; i < 2; i++ {
		if d, err := uc.ExecutarCorpo(context.Background(), corpoEstorno(t)); d != Confirmar || err != nil {
			t.Fatalf("entrega %d: %v / %v", i+1, d, err)
		}
	}
	if n := avisosDoTipo(c.avi.todos(), aviso.Estorno); n != 1 {
		t.Fatalf("a reentrega repetiu o aviso: %d", n)
	}
}

func TestEstornoInvalidoVaiParaQuarentena(t *testing.T) {
	c := montar(t)
	for _, corpo := range []string{`{`, `{"reserva_id":"` + reserva1 + `"}`} {
		if d, _ := estorno(c).ExecutarCorpo(context.Background(), []byte(corpo)); d != Quarentena {
			t.Fatalf("%s: esperava Quarentena, veio %v", corpo, d)
		}
	}
}
