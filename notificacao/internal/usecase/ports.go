package usecase

import (
	"context"
	"errors"
	"time"

	"github.com/oseias/ingressos-golang/notificacao/internal/domain/aviso"
	"github.com/oseias/ingressos-golang/notificacao/internal/domain/ingresso"
)

var (
	ErrStatusDesconhecido = errors.New("usecase: estado de filtro não reconhecido")
)

type Relogio interface{ Agora() time.Time }

type GeradorID interface{ Novo() string }

type Ingressos interface {
	CriarSeAusente(ctx context.Context, ing ingresso.Ingresso) (criado bool, atual ingresso.Ingresso, err error)

	Utilizar(ctx context.Context, id string, agora time.Time) (autorizado bool, err error)

	BuscarPorID(ctx context.Context, id string) (ingresso.Ingresso, error)

	ListarPorUsuario(ctx context.Context, usuarioID string, filtro ingresso.Status) ([]ingresso.Ingresso, error)

	// CancelarDaSessao guarda a sessão como cancelada e cancela, na mesma
	// transação, os ingressos VALIDO dela, devolvendo os que mudaram.
	CancelarDaSessao(ctx context.Context, sessaoID string, agora time.Time) ([]ingresso.Ingresso, error)

	SessaoCancelada(ctx context.Context, sessaoID string) (bool, error)

	// CancelarPorReserva cancela o ingresso da reserva se ele estiver VALIDO e
	// devolve o ingresso como ficou.
	CancelarPorReserva(ctx context.Context, reservaID string) (ingresso.Ingresso, error)
}

type Avisos interface {
	Registrar(ctx context.Context, r aviso.Registro) error

	// ExisteDoTipo diz se o ingresso já tem aviso registrado desse tipo.
	ExisteDoTipo(ctx context.Context, ingressoID string, tipo aviso.Tipo) (bool, error)
}

type Notificador interface {
	Canal() aviso.Canal
	Avisar(ctx context.Context, ing ingresso.Ingresso, tipo aviso.Tipo) error
}

type Assinador interface {
	Gerar(ingressoID string) string
	Verificar(codigo string) (string, error)
}
