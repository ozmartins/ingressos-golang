package usecase

import "context"

type RemoverFilme struct {
	Repo RepositorioFilme
}

func (uc RemoverFilme) Executar(ctx context.Context, filmeID string) error {
	return uc.Repo.MarcarForaDeCartaz(ctx, filmeID)
}
