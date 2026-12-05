package usecase

import (
	"context"
	"encoding/json"
	"errors"
)

var ErrSessaoCanceladaInvalida = errors.New("usecase: anúncio de sessão cancelada inválido")

// CancelarSessao consome sessao.cancelada: registra a sessão e cancela as
// transações dela que ainda esperam a forma de pagamento. As pagas são
// estornadas depois, pela varredura.
type CancelarSessao struct {
	Repo    Repositorio
	Relogio Relogio
}

func (uc CancelarSessao) ExecutarCorpo(ctx context.Context, corpo []byte) (Desfecho, error) {
	var e struct {
		SessaoID string `json:"sessao_id"`
	}
	if err := json.Unmarshal(corpo, &e); err != nil {
		return Quarentena, errors.Join(ErrSessaoCanceladaInvalida, err)
	}
	if e.SessaoID == "" {
		return Quarentena, errors.Join(ErrSessaoCanceladaInvalida, errors.New("sessao_id ausente"))
	}
	if _, err := uc.Repo.RegistrarSessaoCancelada(ctx, e.SessaoID, uc.Relogio.Agora()); err != nil {
		return Requeue, err
	}
	return Confirmar, nil
}
