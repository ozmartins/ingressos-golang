// Package shared define os erros sentinela do domínio do estoque.
package shared

import "errors"

var (
	ErrSolicitacaoInvalida = errors.New("solicitação inválida")

	ErrLimiteExcedido = errors.New("limite de poltronas por bloqueio excedido")

	ErrSessaoNaoProvisionada = errors.New("sessão sem matriz de poltronas provisionada")

	ErrPoltronaInexistente = errors.New("poltrona inexistente na sessão")

	ErrPoltronasIndisponiveis = errors.New("poltronas indisponíveis")

	ErrSessaoDesconhecida = errors.New("sessão desconhecida")

	ErrTransicaoInvalida = errors.New("transição de estado inválida")

	ErrDependenciaIndisponivel = errors.New("dependência indisponível")
)

var (
	ErrSessaoNaoEncontrada = errors.New("sessão não encontrada no catálogo")

	ErrSessaoNaoReservavel = errors.New("sessão não aceita reservas")

	ErrCatalogoIndisponivel = errors.New("catálogo indisponível")

	ErrRespostaInvalidaDoCatalogo = errors.New("resposta inválida do catálogo")
)
