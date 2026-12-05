package usecase

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/oseias/ingressos-golang/pagamento/internal/domain/transacao"
)

func TestCobrancaAprovada(t *testing.T) {
	uc, repo, adq, pub := cenario(ResultadoCobranca{Desfecho: Aprovada, Codigo: "gw-9"})

	d, err := fluxoCompleto(t, uc, repo, intencaoValida())
	if err != nil || d != Confirmar {
		t.Fatalf("esperava Confirmar sem erro, veio %v / %v", d, err)
	}
	if adq.Cobrancas != 1 {
		t.Fatalf("esperava 1 cobrança, veio %d", adq.Cobrancas)
	}
	tr, _ := repo.BuscarPorReserva(context.Background(), "r-1")
	if tr.Status != transacao.Pago || tr.CodigoTransacaoGateway != "gw-9" || tr.PagoEm == nil {
		t.Fatalf("transação mal gravada: %+v", tr)
	}
	if !tr.ResultadoAnunciado {
		t.Fatal("resultado devia estar marcado como anunciado")
	}
	if got := pub.rotas(); len(got) != 1 || got[0] != RoutingKeySucesso {
		t.Fatalf("esperava um pagamento.sucesso, veio %v", got)
	}
}

func TestCobrancaRecusada(t *testing.T) {
	uc, repo, _, pub := cenario(ResultadoCobranca{Desfecho: Recusada, Motivo: transacao.MotivoSaldoInsuficiente})

	if d, err := fluxoCompleto(t, uc, repo, intencaoValida()); err != nil || d != Confirmar {
		t.Fatalf("esperava Confirmar, veio %v / %v", d, err)
	}
	tr, _ := repo.BuscarPorReserva(context.Background(), "r-1")
	if tr.Status != transacao.Recusado || tr.MotivoFalha != transacao.MotivoSaldoInsuficiente {
		t.Fatalf("esperava RECUSADO com motivo, veio %+v", tr)
	}
	if got := pub.rotas(); len(got) != 1 || got[0] != RoutingKeyFalhou {
		t.Fatalf("esperava um pagamento.falhou, veio %v", got)
	}
}

func TestRecusaSemMotivoUsaGenerico(t *testing.T) {
	uc, repo, _, _ := cenario(ResultadoCobranca{Desfecho: Recusada})
	if _, err := fluxoCompleto(t, uc, repo, intencaoValida()); err != nil {
		t.Fatal(err)
	}
	tr, _ := repo.BuscarPorReserva(context.Background(), "r-1")
	if tr.MotivoFalha != transacao.MotivoRecusadoAdquirente {
		t.Fatalf("esperava motivo genérico, veio %q", tr.MotivoFalha)
	}
}

func TestReservaExpiradaNaoCobra(t *testing.T) {
	uc, repo, adq, pub := cenario(ResultadoCobranca{Desfecho: Aprovada})
	i := intencaoValida()
	i.ExpiraEm = prazoIdo.Format(time.RFC3339)

	if d, err := fluxoCompleto(t, uc, repo, i); err != nil || d != Confirmar {
		t.Fatalf("esperava Confirmar, veio %v / %v", d, err)
	}
	if adq.Cobrancas != 0 {
		t.Fatalf("reserva expirada NÃO pode ser cobrada, houve %d cobranças", adq.Cobrancas)
	}
	tr, _ := repo.BuscarPorReserva(context.Background(), "r-1")
	if tr.Status != transacao.Cancelado || tr.MotivoFalha != transacao.MotivoReservaExpirada {
		t.Fatalf("esperava CANCELADO/RESERVA_EXPIRADA, veio %+v", tr)
	}
	if got := pub.rotas(); len(got) != 1 || got[0] != RoutingKeyFalhou {
		t.Fatalf("esperava pagamento.falhou, veio %v", got)
	}
}

func TestAnuncioInvalidoVaiParaQuarentena(t *testing.T) {
	casos := map[string]func(*Intencao){
		"sem reserva":      func(i *Intencao) { i.ReservaID = "" },
		"sem usuario":      func(i *Intencao) { i.UsuarioID = "" },
		"sem valor":        func(i *Intencao) { i.ValorTotal = "" },
		"valor zero":       func(i *Intencao) { i.ValorTotal = "0.00" },
		"valor negativo":   func(i *Intencao) { i.ValorTotal = "-10.00" },
		"sem prazo":        func(i *Intencao) { i.ExpiraEm = "" },
		"prazo malformado": func(i *Intencao) { i.ExpiraEm = "ontem" },
	}
	for nome, quebrar := range casos {
		t.Run(nome, func(t *testing.T) {
			uc, repo, adq, pub := cenario(ResultadoCobranca{Desfecho: Aprovada})
			i := intencaoValida()
			quebrar(&i)

			d, err := fluxoCompleto(t, uc, repo, i)
			if d != Quarentena {
				t.Fatalf("esperava Quarentena, veio %v", d)
			}
			if !errors.Is(err, ErrIntencaoInvalida) {
				t.Fatalf("esperava ErrIntencaoInvalida, veio %v", err)
			}
			if adq.Cobrancas != 0 {
				t.Fatal("anúncio inválido não pode gerar cobrança")
			}
			if len(repo.porReserva) != 0 {
				t.Fatal("anúncio inválido não pode criar transação")
			}
			if len(pub.Publicados) != 0 {
				t.Fatal("anúncio inválido não pode ser anunciado")
			}
		})
	}
}

func TestOrdemGravarPublicarMarcar(t *testing.T) {
	uc, repo, _, pub := cenario(ResultadoCobranca{Desfecho: Aprovada, Codigo: "gw"})
	pub.erro = errInfra

	d, err := fluxoCompleto(t, uc, repo, intencaoValida())
	if d != Requeue || !errors.Is(err, errInfra) {
		t.Fatalf("falha ao publicar deve devolver Requeue, veio %v / %v", d, err)
	}
	tr, _ := repo.BuscarPorReserva(context.Background(), "r-1")
	if tr.Status != transacao.Pago {
		t.Fatal("o estado final deve estar gravado mesmo com a publicação falhando")
	}
	if tr.ResultadoAnunciado {
		t.Fatal("não se marca como anunciado o que não foi publicado")
	}
}

func TestAdquirenteIndisponivelDevolveAFila(t *testing.T) {
	uc, repo, _, pub := cenario(ResultadoCobranca{})
	uc.Adquirente = &adquirenteFalso{erro: errInfra}

	d, err := fluxoCompleto(t, uc, repo, intencaoValida())
	if d != Requeue || !errors.Is(err, errInfra) {
		t.Fatalf("esperava Requeue com o erro de infra, veio %v / %v", d, err)
	}
	tr, _ := repo.BuscarPorReserva(context.Background(), "r-1")
	if tr.Status != transacao.Processando {
		t.Fatalf("transação devia seguir PROCESSANDO, veio %s", tr.Status)
	}
	if len(pub.Publicados) != 0 {
		t.Fatal("nada pode ser anunciado sem desfecho")
	}
}

func TestDesfechoIndeterminadoNaoAnunciaEVaiParaQuarentena(t *testing.T) {
	uc, repo, adq, pub := cenario(ResultadoCobranca{Desfecho: Indeterminada})

	d, err := fluxoCompleto(t, uc, repo, intencaoValida())
	if err != nil {
		t.Fatalf("desfecho indeterminado não é erro do processamento: %v", err)
	}
	if d != Quarentena {
		t.Fatalf("esperava Quarentena, veio %v", d)
	}
	tr, _ := repo.BuscarPorReserva(context.Background(), "r-1")
	if tr.Status != transacao.PendenteVerificacao {
		t.Fatalf("esperava PENDENTE_VERIFICACAO, veio %s", tr.Status)
	}
	if tr.ResultadoAnunciado {
		t.Fatal("PENDENTE_VERIFICACAO nunca é marcada como anunciada")
	}
	if len(pub.Publicados) != 0 {
		t.Fatalf("nenhum anúncio pode ser publicado, veio %v", pub.rotas())
	}
	if adq.Cobrancas != 1 {
		t.Fatalf("esperava exatamente uma tentativa, veio %d", adq.Cobrancas)
	}
}

func TestPrazoDoAdquirenteProduzDesfechoIndeterminado(t *testing.T) {
	repo, pub := novoRepo(), &publicadorFalso{}
	uc := ProcessarPagamento{
		Repo: repo, Adquirente: adquirenteLento{},
		Publicador: pub, Relogio: relogioFixo{instante}, IDs: idsFixos{"t-1"},
		PrazoAdquirente: 50 * time.Millisecond,
	}

	d, err := fluxoCompleto(t, uc, repo, intencaoValida())
	if err != nil {
		t.Fatalf("prazo estourado não é erro do processamento: %v", err)
	}
	if d != Quarentena {
		t.Fatalf("esperava Quarentena, veio %v", d)
	}
	tr, _ := repo.BuscarPorReserva(context.Background(), "r-1")
	if tr.Status != transacao.PendenteVerificacao {
		t.Fatalf("esperava PENDENTE_VERIFICACAO, veio %s", tr.Status)
	}
	if !tr.CobrancaEmitida {
		t.Fatal("prazo estourado não pode liberar o direito de cobrar")
	}
	if len(pub.Publicados) != 0 {
		t.Fatalf("nada pode ser anunciado, veio %v", pub.rotas())
	}
}

func TestSemPrazoConfiguradoNaoHaDeadline(t *testing.T) {
	repo := novoRepo()
	uc := ProcessarPagamento{
		Repo: repo, Adquirente: &adquirenteFalso{resultado: ResultadoCobranca{Desfecho: Aprovada, Codigo: "gw"}},
		Publicador: &publicadorFalso{}, Relogio: relogioFixo{instante}, IDs: idsFixos{"t-1"},
	}
	if _, err := fluxoCompleto(t, uc, repo, intencaoValida()); err != nil {
		t.Fatal(err)
	}
	tr, _ := repo.BuscarPorReserva(context.Background(), "r-1")
	if tr.Status != transacao.Pago {
		t.Fatalf("esperava PAGO, veio %s", tr.Status)
	}
}

func TestReentregaEmCadaEstado(t *testing.T) {
	base := func() transacao.Transacao {
		t := transacao.Nova("t-existente", "r-1", "u-1", "84.00", instante.Add(10*time.Minute), instante)
		t.Status, t.FormaPagamento = transacao.Processando, transacao.PIX
		return t
	}
	casos := []struct {
		nome      string
		preparar  func() transacao.Transacao
		desfecho  Desfecho
		republica bool
		cobrancas int
	}{
		{
			nome:      "processando sem cobranca emitida: retoma com seguranca",
			preparar:  base,
			desfecho:  Confirmar,
			republica: true,
			cobrancas: 1,
		},
		{
			nome: "processando com cobranca emitida: nao recobra, volta para a fila",
			preparar: func() transacao.Transacao {
				t := base()
				t.CobrancaEmitida = true
				return t
			},
			desfecho:  Requeue,
			republica: false,
			cobrancas: 0,
		},
		{
			nome: "pago e ja anunciado: nada a fazer",
			preparar: func() transacao.Transacao {
				t := base()
				_ = t.Aprovar("gw", instante)
				_ = t.MarcarAnunciado(instante)
				return t
			},
			desfecho:  Confirmar,
			republica: false,
		},
		{
			nome: "pago com anuncio pendente: republica",
			preparar: func() transacao.Transacao {
				t := base()
				_ = t.Aprovar("gw", instante)
				return t
			},
			desfecho:  Confirmar,
			republica: true,
		},
		{
			nome: "recusado com anuncio pendente: republica",
			preparar: func() transacao.Transacao {
				t := base()
				_ = t.Recusar(transacao.MotivoCartaoRecusado, instante)
				return t
			},
			desfecho:  Confirmar,
			republica: true,
		},
		{
			nome: "cancelado com anuncio pendente: republica",
			preparar: func() transacao.Transacao {
				t := base()
				_ = t.Cancelar(transacao.MotivoReservaExpirada, instante)
				return t
			},
			desfecho:  Confirmar,
			republica: true,
		},
		{
			nome: "pendente de verificacao: nunca republica",
			preparar: func() transacao.Transacao {
				t := base()
				_ = t.MarcarPendenteVerificacao(instante)
				return t
			},
			desfecho:  Confirmar,
			republica: false,
		},
	}

	for _, c := range casos {
		t.Run(c.nome, func(t *testing.T) {
			uc, repo, adq, pub := cenario(ResultadoCobranca{Desfecho: Aprovada, Codigo: "novo"})
			semeada := c.preparar()
			repo.semear(semeada)

			d, err := uc.Cobrar(context.Background(), semeada)
			if err != nil {
				t.Fatalf("erro inesperado: %v", err)
			}
			if d != c.desfecho {
				t.Fatalf("esperava %v, veio %v", c.desfecho, d)
			}
			if adq.Cobrancas != c.cobrancas {
				t.Fatalf("esperava %d cobranças, houve %d", c.cobrancas, adq.Cobrancas)
			}
			if c.republica && len(pub.Publicados) != 1 {
				t.Fatalf("esperava republicação, veio %d anúncios", len(pub.Publicados))
			}
			if !c.republica && len(pub.Publicados) != 0 {
				t.Fatalf("não devia republicar, veio %v", pub.rotas())
			}
		})
	}
}

func TestEntregasSimultaneasCobramUmaVez(t *testing.T) {
	uc, repo, adq, pub := cenario(ResultadoCobranca{Desfecho: Aprovada, Codigo: "gw"})

	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, _ = fluxoCompleto(t, uc, repo, intencaoValida())
		}()
	}
	wg.Wait()

	if adq.Cobrancas != 1 {
		t.Fatalf("esperava exatamente 1 cobrança, veio %d", adq.Cobrancas)
	}
	if len(repo.porReserva) != 1 {
		t.Fatalf("esperava 1 transação, veio %d", len(repo.porReserva))
	}
	if len(pub.Publicados) == 0 {
		t.Fatal("o resultado precisa ser anunciado ao menos uma vez")
	}
	for _, f := range pub.Publicados {
		if f.MessageID != "t-1" || f.RoutingKey != RoutingKeySucesso {
			t.Fatalf("anúncio divergente entre as entregas: %+v", f)
		}
	}
}

func TestFatoSucessoConformeContrato(t *testing.T) {
	tr := transacao.Nova("t-1", "r-1", "u-1", "84.00", instante.Add(10*time.Minute), instante)
	if err := tr.Aprovar("gw-1", instante); err != nil {
		t.Fatal(err)
	}
	f, err := MontarFato(tr)
	if err != nil {
		t.Fatal(err)
	}
	if f.RoutingKey != "pagamento.sucesso" || f.MessageID != "t-1" {
		t.Fatalf("roteamento errado: %+v", f)
	}

	var m map[string]any
	if err := json.Unmarshal(f.Payload, &m); err != nil {
		t.Fatal(err)
	}
	for _, campo := range []string{"evento", "versao", "ocorrido_em", "transacao_id",
		"reserva_id", "usuario_id", "valor_total", "pago_em"} {
		if _, ok := m[campo]; !ok {
			t.Fatalf("campo %q ausente no payload", campo)
		}
	}
	if m["evento"] != "PAGAMENTO_SUCESSO" {
		t.Fatalf("evento errado: %v", m["evento"])
	}
	if !strings.Contains(string(f.Payload), `"valor_total":84.00`) {
		t.Fatalf("valor_total deve ser numérico e preservar centavos: %s", f.Payload)
	}
	if _, err := time.Parse(time.RFC3339, m["pago_em"].(string)); err != nil {
		t.Fatalf("pago_em não é RFC 3339: %v", m["pago_em"])
	}
}

func TestFatoFalhouConformeContrato(t *testing.T) {
	tr := transacao.Nova("t-1", "r-1", "u-1", "84.00", instante.Add(10*time.Minute), instante)
	if err := tr.Recusar(transacao.MotivoSaldoInsuficiente, instante); err != nil {
		t.Fatal(err)
	}
	f, err := MontarFato(tr)
	if err != nil {
		t.Fatal(err)
	}
	if f.RoutingKey != "pagamento.falhou" {
		t.Fatalf("roteamento errado: %s", f.RoutingKey)
	}
	var m map[string]any
	if err := json.Unmarshal(f.Payload, &m); err != nil {
		t.Fatal(err)
	}
	if m["evento"] != "PAGAMENTO_FALHOU" || m["motivo"] != "SALDO_INSUFICIENTE" {
		t.Fatalf("payload fora do contrato: %v", m)
	}
	if m["reserva_id"] != "r-1" {
		t.Fatalf("reserva_id é o que o Servico-Estoque consome: %v", m["reserva_id"])
	}
}

func TestPendenteVerificacaoNuncaViraFato(t *testing.T) {
	tr := transacao.Nova("t-1", "r-1", "u-1", "84.00", instante.Add(10*time.Minute), instante)
	if err := tr.MarcarPendenteVerificacao(instante); err != nil {
		t.Fatal(err)
	}
	if _, err := MontarFato(tr); err == nil {
		t.Fatal("PENDENTE_VERIFICACAO não pode virar fato publicável")
	}
}

func TestSessaoEPoltronasDaReservaSeguemNoFatoDeSucesso(t *testing.T) {
	uc, repo, _, pub := cenario(ResultadoCobranca{Desfecho: Aprovada, Codigo: "gw-1"})
	i := intencaoValida()
	i.SessaoID = "s-1"
	i.PoltronasIDs = []string{"A1", "A2"}

	if d, err := fluxoCompleto(t, uc, repo, i); err != nil || d != Confirmar {
		t.Fatalf("esperava Confirmar sem erro, veio %v / %v", d, err)
	}
	if len(pub.Publicados) != 1 {
		t.Fatalf("esperava 1 fato, veio %d", len(pub.Publicados))
	}
	var fato FatoPagamentoSucesso
	if err := json.Unmarshal(pub.Publicados[0].Payload, &fato); err != nil {
		t.Fatal(err)
	}
	if fato.SessaoID != "s-1" || strings.Join(fato.PoltronasIDs, ",") != "A1,A2" {
		t.Fatalf("sessão/poltronas não chegaram ao fato: %+v", fato)
	}
}

func TestFatoDeSucessoSemSessaoOmiteOsCampos(t *testing.T) {
	tr := transacao.Nova("t-1", "r-1", "u-1", "84.00", instante.Add(10*time.Minute), instante)
	if err := tr.Aprovar("gw-1", instante); err != nil {
		t.Fatal(err)
	}
	f, err := MontarFato(tr)
	if err != nil {
		t.Fatal(err)
	}
	for _, campo := range []string{"sessao_id", "poltronas_ids"} {
		if strings.Contains(string(f.Payload), campo) {
			t.Fatalf("%s deveria ser omitido: %s", campo, f.Payload)
		}
	}
}

func TestFatoEstornadoConformeContrato(t *testing.T) {
	tr := transacao.Nova("t-1", "r-1", "u-1", "42.00", instante.Add(10*time.Minute), instante)
	_ = tr.EscolherForma(transacao.PIX, instante)
	_ = tr.Aprovar("gw-1", instante)
	tr.SessaoID = "s1"
	tr.Poltronas = []string{"A1"}
	estornoEm := instante.Add(time.Hour)
	if err := tr.Estornar(estornoEm); err != nil {
		t.Fatal(err)
	}
	f, err := MontarFato(tr)
	if err != nil {
		t.Fatal(err)
	}
	if f.RoutingKey != "pagamento.estornado" || f.MessageID != "t-1" {
		t.Fatalf("roteamento errado: %+v", f)
	}
	var m map[string]any
	if err := json.Unmarshal(f.Payload, &m); err != nil {
		t.Fatal(err)
	}
	quer := estornoEm.UTC().Format(time.RFC3339)
	if m["evento"] != "PAGAMENTO_ESTORNADO" || m["versao"] != float64(1) || m["motivo"] != "SESSAO_CANCELADA" ||
		m["estornado_em"] != quer || m["ocorrido_em"] != quer || m["transacao_id"] != "t-1" ||
		m["reserva_id"] != "r-1" || m["usuario_id"] != "u-1" || m["sessao_id"] != "s1" {
		t.Fatalf("payload fora do contrato: %v", m)
	}
	if !strings.Contains(string(f.Payload), `"valor_total":42.00`) || !strings.Contains(string(f.Payload), `"poltronas_ids":["A1"]`) {
		t.Fatalf("valor/poltronas fora do contrato: %s", f.Payload)
	}

	semSessao := transacao.Nova("t-2", "r-2", "u-1", "42.00", instante.Add(10*time.Minute), instante)
	_ = semSessao.EscolherForma(transacao.PIX, instante)
	_ = semSessao.Aprovar("gw-2", instante)
	_ = semSessao.Estornar(estornoEm)
	f2, err := MontarFato(semSessao)
	if err != nil {
		t.Fatal(err)
	}
	for _, campo := range []string{"sessao_id", "poltronas_ids"} {
		if strings.Contains(string(f2.Payload), campo) {
			t.Fatalf("%s deveria ser omitido: %s", campo, f2.Payload)
		}
	}
}
