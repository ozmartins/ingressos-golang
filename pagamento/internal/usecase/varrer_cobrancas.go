package usecase

import (
	"context"
	"errors"
	"log/slog"

	"github.com/oseias/ingressos-golang/pagamento/internal/domain/transacao"
)

type VarrerCobrancas struct {
	Repo     Repositorio
	Cobranca ProcessarPagamento
	Relogio  Relogio

	Lote int

	// ComRequestID devolve ctx carregando o request id gravado na transação
	// (nil = não restaura). A varredura roda fora de qualquer requisição.
	ComRequestID func(ctx context.Context, id string) context.Context
}

func (uc VarrerCobrancas) contextoDe(ctx context.Context, requestID string) context.Context {
	if uc.ComRequestID == nil || requestID == "" {
		return ctx
	}
	return uc.ComRequestID(ctx, requestID)
}

const lotePadraoVarredura = 50

func (uc VarrerCobrancas) Executar(ctx context.Context) error {
	lote := uc.Lote
	if lote <= 0 {
		lote = lotePadraoVarredura
	}

	if err := uc.desistirDasVencidas(ctx, lote); err != nil {
		return err
	}
	if err := uc.cobrarAsEscolhidas(ctx, lote); err != nil {
		return err
	}
	if err := uc.estornarSessoesCanceladas(ctx, lote); err != nil {
		return err
	}
	return uc.republicarAnunciosPendentes(ctx, lote)
}

func (uc VarrerCobrancas) republicarAnunciosPendentes(ctx context.Context, lote int) error {
	pendentes, err := uc.Repo.AnunciosPendentes(ctx, lote)
	if err != nil {
		return err
	}
	for _, t := range pendentes {
		uc.anunciar(ctx, t)
	}
	return nil
}

func (uc VarrerCobrancas) desistirDasVencidas(ctx context.Context, lote int) error {
	canceladas, err := uc.Repo.CancelarEsperasVencidas(ctx, uc.Relogio.Agora(), lote)
	if err != nil {
		return err
	}
	for _, t := range canceladas {
		uc.anunciar(ctx, t)
	}
	return nil
}

func (uc VarrerCobrancas) cobrarAsEscolhidas(ctx context.Context, lote int) error {
	pendentes, err := uc.Repo.AguardandoCobranca(ctx, lote)
	if err != nil {
		return err
	}
	for _, t := range pendentes {
		ctxT := uc.contextoDe(ctx, t.RequestID)
		if _, err := uc.Cobranca.Cobrar(ctxT, t); err != nil {
			// Uma transação com defeito não pode travar o lote: registra e
			// segue; a próxima varredura tenta de novo.
			slog.WarnContext(ctxT, "falha ao cobrar transação na varredura",
				"transacao_id", t.ID, "erro", err)
		}
	}
	return nil
}

// estornarSessoesCanceladas devolve as transações pagas de sessões canceladas,
// inclusive as aprovadas depois do cancelamento. O anúncio (pagamento.estornado)
// sai pelo passo seguinte, republicarAnunciosPendentes.
func (uc VarrerCobrancas) estornarSessoesCanceladas(ctx context.Context, lote int) error {
	pagas, err := uc.Repo.PagasDeSessoesCanceladas(ctx, lote)
	if err != nil {
		return err
	}
	for _, t := range pagas {
		ctxT := uc.contextoDe(ctx, t.RequestID)
		if err := uc.estornar(ctxT, t); err != nil {
			slog.WarnContext(ctxT, "falha ao estornar transação na varredura",
				"transacao_id", t.ID, "erro", err)
		}
	}
	return nil
}

// estornar reivindica t, chama o adquirente e grava o estorno. Quem perde a
// reivindicação não faz nada: outra execução está estornando.
func (uc VarrerCobrancas) estornar(ctx context.Context, t transacao.Transacao) error {
	agora := uc.Relogio.Agora()
	ganhou, err := uc.Repo.ReivindicarEstorno(ctx, t.ID, agora)
	if err != nil || !ganhou {
		return err
	}
	if _, err := uc.Cobranca.Adquirente.Estornar(ctx, Estorno{
		TransacaoID: t.ID, CodigoGateway: t.CodigoTransacaoGateway, ValorTotal: t.ValorTotal,
	}); err != nil {
		if e := uc.Repo.LiberarEstorno(ctx, t.ID, uc.Relogio.Agora()); e != nil {
			return errors.Join(err, e)
		}
		return err
	}
	if err := t.Estornar(uc.Relogio.Agora()); err != nil {
		return err
	}
	return uc.Repo.ConcluirEstorno(ctx, t)
}

// anunciar republica o resultado de t; a falha é registrada e a varredura
// continua, pois o anúncio segue pendente e será retentado.
func (uc VarrerCobrancas) anunciar(ctx context.Context, t transacao.Transacao) {
	ctxT := uc.contextoDe(ctx, t.RequestID)
	if _, err := uc.Cobranca.anunciar(ctxT, t); err != nil {
		slog.WarnContext(ctxT, "falha ao anunciar resultado da transação na varredura",
			"transacao_id", t.ID, "erro", err)
	}
}
