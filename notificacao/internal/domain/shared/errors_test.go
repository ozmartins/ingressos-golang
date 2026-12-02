package shared

import (
	"errors"
	"testing"
)

func TestNaoEncontradoCasaComSentinelaENaoComBanco(t *testing.T) {
	err := NaoEncontrado("recurso", "42")
	if !errors.Is(err, ErrNaoEncontrado) {
		t.Fatalf("queria ErrNaoEncontrado, veio %v", err)
	}
	if errors.Is(err, ErrBancoIndisponivel) {
		t.Fatal("não encontrado não pode casar com banco indisponível")
	}
	var ausente RecursoAusente
	if !errors.As(err, &ausente) || ausente.Recurso != "recurso" || ausente.ID != "42" {
		t.Fatalf("RecursoAusente inesperado: %+v", ausente)
	}
}
