package postgres

import (
	"context"

	"gorm.io/gorm"

	"github.com/oseias/ingressos-golang/notificacao/internal/domain/aviso"
)

type Avisos struct{ DB *gorm.DB }

func (r Avisos) Registrar(ctx context.Context, reg aviso.Registro) error {
	linha := avisoParaLinha(reg)
	if err := r.DB.WithContext(ctx).Create(&linha).Error; err != nil {
		return falhaInfra("registrar aviso", err)
	}
	return nil
}

func (r Avisos) ExisteDoTipo(ctx context.Context, ingressoID string, tipo aviso.Tipo) (bool, error) {
	var n int64
	err := r.DB.WithContext(ctx).Model(&avisoRow{}).
		Where("ingresso_id = ? AND tipo = ?", ingressoID, string(tipo)).Count(&n).Error
	if err != nil {
		return false, falhaInfra("consultar avisos", err)
	}
	return n > 0, nil
}
