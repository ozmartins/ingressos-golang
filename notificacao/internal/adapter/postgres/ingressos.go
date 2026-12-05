package postgres

import (
	"context"
	"errors"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/oseias/ingressos-golang/notificacao/internal/domain/ingresso"
	"github.com/oseias/ingressos-golang/notificacao/internal/domain/shared"
)

type Ingressos struct{ DB *gorm.DB }

func (r Ingressos) CriarSeAusente(ctx context.Context, i ingresso.Ingresso) (bool, ingresso.Ingresso, error) {
	linha := paraLinha(i)

	res := r.DB.WithContext(ctx).
		Clauses(clause.OnConflict{Columns: []clause.Column{{Name: "reserva_id"}}, DoNothing: true}).
		Create(&linha)
	if res.Error != nil {
		return false, ingresso.Ingresso{}, falhaInfra("inserir ingresso", res.Error)
	}
	if res.RowsAffected == 1 {
		return true, linha.paraDominio(), nil
	}

	atual, err := r.buscarPorReserva(ctx, i.ReservaID)
	if err != nil {
		return false, ingresso.Ingresso{}, err
	}
	return false, atual, nil
}

func (r Ingressos) Utilizar(ctx context.Context, id string, agora time.Time) (bool, error) {
	res := r.DB.WithContext(ctx).
		Model(&ingressoRow{}).
		Where("id = ? AND status = ?", id, string(ingresso.Valido)).
		Updates(map[string]any{"status": string(ingresso.Utilizado), "utilizado_em": agora})
	if res.Error != nil {
		return false, falhaInfra("dar baixa no ingresso", res.Error)
	}
	return res.RowsAffected == 1, nil
}

func (r Ingressos) BuscarPorID(ctx context.Context, id string) (ingresso.Ingresso, error) {
	var linha ingressoRow
	err := r.DB.WithContext(ctx).Where("id = ?", id).Take(&linha).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ingresso.Ingresso{}, shared.NaoEncontrado("ingresso", id)
	}
	if err != nil {
		return ingresso.Ingresso{}, falhaInfra("buscar ingresso", err)
	}
	return linha.paraDominio(), nil
}

func (r Ingressos) ListarPorUsuario(ctx context.Context, usuarioID string, filtro ingresso.Status) ([]ingresso.Ingresso, error) {
	consulta := r.DB.WithContext(ctx).Where("usuario_id = ?", usuarioID)
	if filtro != "" {
		consulta = consulta.Where("status = ?", string(filtro))
	}

	var linhas []ingressoRow
	if err := consulta.Order("criado_em DESC, id DESC").Find(&linhas).Error; err != nil {
		return nil, falhaInfra("listar ingressos", err)
	}

	lista := make([]ingresso.Ingresso, 0, len(linhas))
	for _, l := range linhas {
		lista = append(lista, l.paraDominio())
	}
	return lista, nil
}

func (r Ingressos) buscarPorReserva(ctx context.Context, reservaID string) (ingresso.Ingresso, error) {
	var linha ingressoRow
	err := r.DB.WithContext(ctx).Where("reserva_id = ?", reservaID).Take(&linha).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ingresso.Ingresso{}, shared.NaoEncontrado("ingresso", reservaID)
	}
	if err != nil {
		return ingresso.Ingresso{}, falhaInfra("buscar ingresso por reserva", err)
	}
	return linha.paraDominio(), nil
}

type sessaoCanceladaRow struct {
	SessaoID    string    `gorm:"column:sessao_id;primaryKey"`
	CanceladaEm time.Time `gorm:"column:cancelada_em"`
}

func (sessaoCanceladaRow) TableName() string { return "sessoes_canceladas" }

func (r Ingressos) CancelarDaSessao(ctx context.Context, sessaoID string, agora time.Time) ([]ingresso.Ingresso, error) {
	var linhas []ingressoRow
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Clauses(clause.OnConflict{DoNothing: true}).
			Create(&sessaoCanceladaRow{SessaoID: sessaoID, CanceladaEm: agora}).Error; err != nil {
			return err
		}
		return tx.Model(&linhas).
			Clauses(clause.Returning{}).
			Where("sessao_id = ? AND status = ?", sessaoID, string(ingresso.Valido)).
			Update("status", string(ingresso.Cancelado)).Error
	})
	if err != nil {
		return nil, falhaInfra("cancelar ingressos da sessão", err)
	}
	lista := make([]ingresso.Ingresso, 0, len(linhas))
	for _, l := range linhas {
		lista = append(lista, l.paraDominio())
	}
	return lista, nil
}

func (r Ingressos) SessaoCancelada(ctx context.Context, sessaoID string) (bool, error) {
	var n int64
	if err := r.DB.WithContext(ctx).Model(&sessaoCanceladaRow{}).Where("sessao_id = ?", sessaoID).Count(&n).Error; err != nil {
		return false, falhaInfra("consultar sessão cancelada", err)
	}
	return n > 0, nil
}

func (r Ingressos) CancelarPorReserva(ctx context.Context, reservaID string) (ingresso.Ingresso, error) {
	if err := r.DB.WithContext(ctx).Model(&ingressoRow{}).
		Where("reserva_id = ? AND status = ?", reservaID, string(ingresso.Valido)).
		Update("status", string(ingresso.Cancelado)).Error; err != nil {
		return ingresso.Ingresso{}, falhaInfra("cancelar ingresso da reserva", err)
	}
	return r.buscarPorReserva(ctx, reservaID)
}
