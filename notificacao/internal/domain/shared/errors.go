// Package shared define os erros compartilhados do domínio de notificacao.
//
// Segue o mesmo padrão do catálogo: ErrNaoEncontrado (recurso ausente) e
// ErrBancoIndisponivel (falha de infraestrutura) são categorias distintas.
package shared

import (
	"errors"
	"fmt"
)

var (
	ErrNaoEncontrado = errors.New("recurso não encontrado")

	ErrBancoIndisponivel = errors.New("banco de dados indisponível")
)

// RecursoAusente indica qual recurso não foi encontrado; casa com ErrNaoEncontrado via errors.Is.
type RecursoAusente struct {
	Recurso string
	ID      string
}

func NaoEncontrado(recurso, id string) error {
	return RecursoAusente{Recurso: recurso, ID: id}
}

func (e RecursoAusente) Error() string {
	return fmt.Sprintf("%s: %s %s", ErrNaoEncontrado, e.Recurso, e.ID)
}

func (e RecursoAusente) Unwrap() error { return ErrNaoEncontrado }
