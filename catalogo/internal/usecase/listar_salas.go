package usecase

import (
	"context"

	"github.com/oseias/ingressos-golang/catalogo/internal/domain/catalogo"
	"github.com/oseias/ingressos-golang/catalogo/internal/domain/shared"
)

type ListarSalas struct {
	Cinemas RepositorioCinema
	Salas   RepositorioSala
}

func (uc ListarSalas) Executar(ctx context.Context, filtro FiltroSalas, req shared.PageRequest) (shared.Page[catalogo.Sala], error) {
	if filtro.CinemaID != "" {
		existe, err := uc.Cinemas.Existe(ctx, filtro.CinemaID)
		if err != nil {
			return shared.Page[catalogo.Sala]{}, err
		}
		if !existe {
			return shared.Page[catalogo.Sala]{}, shared.NaoEncontrado("cinema", filtro.CinemaID)
		}
	}
	return uc.Salas.Listar(ctx, filtro, req)
}
