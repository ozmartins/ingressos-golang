package usecase

import "context"

type RemoverCinema struct {
	Repo RepositorioCinema
}

func (uc RemoverCinema) Executar(ctx context.Context, cinemaID string) error {
	return uc.Repo.Desativar(ctx, cinemaID)
}
