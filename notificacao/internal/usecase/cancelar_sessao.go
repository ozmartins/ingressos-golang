package usecase

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/oseias/ingressos-golang/notificacao/internal/domain/aviso"
)

var ErrSessaoCanceladaInvalida = errors.New("usecase: anúncio de sessão cancelada inválido")

// CancelarIngressosDaSessao consome sessao.cancelada: cancela os ingressos
// VALIDO da sessão e avisa os donos. Só avisa os que esta execução mudou, então
// a reentrega da mensagem não repete aviso.
type CancelarIngressosDaSessao struct {
	Ingressos   Ingressos
	Avisos      Avisos
	Notificador Notificador
	PrazoAviso  time.Duration
	Relogio     Relogio
	IDs         GeradorID
}

func (u CancelarIngressosDaSessao) ExecutarCorpo(ctx context.Context, corpo []byte) (Desfecho, error) {
	var e struct {
		SessaoID string `json:"sessao_id"`
	}
	if err := json.Unmarshal(corpo, &e); err != nil {
		return Quarentena, fmt.Errorf("%w: json ilegível: %w", ErrSessaoCanceladaInvalida, err)
	}
	if e.SessaoID == "" {
		return Quarentena, fmt.Errorf("%w: sessao_id ausente", ErrSessaoCanceladaInvalida)
	}

	cancelados, err := u.Ingressos.CancelarDaSessao(ctx, e.SessaoID, u.Relogio.Agora())
	if err != nil {
		return NovaTentativa, fmt.Errorf("cancelar ingressos da sessão: %w", err)
	}
	av := avisador{Avisos: u.Avisos, Notificador: u.Notificador, PrazoAviso: u.PrazoAviso, Relogio: u.Relogio, IDs: u.IDs}
	for _, ing := range cancelados {
		av.avisar(ctx, ing, aviso.Cancelamento)
	}
	return Confirmar, nil
}
