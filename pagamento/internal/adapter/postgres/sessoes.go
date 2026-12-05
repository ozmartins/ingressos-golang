package postgres

import (
	"context"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/oseias/ingressos-golang/pagamento/internal/domain/transacao"
	"github.com/oseias/ingressos-golang/pagamento/internal/usecase"
)

// Cancelamento de sessão e estorno das transações pagas dela.

func (r *Repositorio) RegistrarSessaoCancelada(ctx context.Context, sessaoID string, agora time.Time) ([]transacao.Transacao, error) {
	var linhas []transacaoRow
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Clauses(clause.OnConflict{DoNothing: true}).
			Create(&sessaoCanceladaRow{SessaoID: sessaoID, CanceladaEm: agora}).Error; err != nil {
			return err
		}
		return tx.Model(&linhas).
			Clauses(clause.Returning{}).
			Where("sessao_id = ? AND status = ?", sessaoID, string(transacao.AguardandoForma)).
			Updates(map[string]any{
				"status":        string(transacao.Cancelado),
				"motivo_falha":  string(transacao.MotivoSessaoCancelada),
				"atualizado_em": agora,
			}).Error
	})
	if err != nil {
		return nil, falhaInfra(err)
	}
	return paraDominioLista(linhas), nil
}

func (r *Repositorio) SessaoCancelada(ctx context.Context, sessaoID string) (bool, error) {
	var n int64
	err := r.db.WithContext(ctx).Model(&sessaoCanceladaRow{}).Where("sessao_id = ?", sessaoID).Count(&n).Error
	return n > 0, falhaInfra(err)
}

func (r *Repositorio) PagasDeSessoesCanceladas(ctx context.Context, limite int) ([]transacao.Transacao, error) {
	var linhas []transacaoRow
	err := r.db.WithContext(ctx).
		Where("status = ? AND NOT estorno_emitido AND sessao_id IN (?)", string(transacao.Pago),
			r.db.Model(&sessaoCanceladaRow{}).Select("sessao_id")).
		Order("pago_em").Limit(limite).
		Find(&linhas).Error
	return paraDominioLista(linhas), falhaInfra(err)
}

func (r *Repositorio) ReivindicarEstorno(ctx context.Context, id string, agora time.Time) (bool, error) {
	res := r.db.WithContext(ctx).Model(&transacaoRow{}).
		Where("id = ? AND status = ? AND NOT estorno_emitido", id, string(transacao.Pago)).
		Updates(map[string]any{"estorno_emitido": true, "atualizado_em": agora})
	if res.Error != nil {
		return false, falhaInfra(res.Error)
	}
	return res.RowsAffected == 1, nil
}

func (r *Repositorio) LiberarEstorno(ctx context.Context, id string, agora time.Time) error {
	res := r.db.WithContext(ctx).Model(&transacaoRow{}).
		Where("id = ? AND status = ?", id, string(transacao.Pago)).
		Updates(map[string]any{"estorno_emitido": false, "atualizado_em": agora})
	return falhaInfra(res.Error)
}

func (r *Repositorio) ConcluirEstorno(ctx context.Context, t transacao.Transacao) error {
	res := r.db.WithContext(ctx).Model(&transacaoRow{}).
		Where("id = ? AND status = ? AND estorno_emitido", t.ID, string(transacao.Pago)).
		Updates(map[string]any{
			"status":              string(t.Status),
			"motivo_falha":        nuloSeVazio(string(t.MotivoFalha)),
			"estornado_em":        t.EstornadoEm,
			"resultado_anunciado": false,
			"atualizado_em":       t.AtualizadoEm,
		})
	if res.Error != nil {
		return falhaInfra(res.Error)
	}
	if res.RowsAffected == 0 {
		return usecase.ErrJaFinalizada
	}
	return nil
}
