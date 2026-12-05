package usecase

import (
	"context"
	"errors"
	"time"

	"github.com/oseias/ingressos-golang/pagamento/internal/domain/transacao"
)

var (
	ErrJaFinalizada = errors.New("usecase: transação já finalizada por outra execução")
)

type Relogio interface{ Agora() time.Time }

type GeradorID interface{ Novo() string }

type Repositorio interface {
	CriarSeAusente(ctx context.Context, t transacao.Transacao) (criada bool, atual transacao.Transacao, err error)

	BuscarPorReserva(ctx context.Context, reservaID string) (transacao.Transacao, error)

	RegistrarEscolha(ctx context.Context, t transacao.Transacao) error

	AguardandoCobranca(ctx context.Context, limite int) ([]transacao.Transacao, error)

	CancelarEsperasVencidas(ctx context.Context, agora time.Time, limite int) ([]transacao.Transacao, error)

	AnunciosPendentes(ctx context.Context, limite int) ([]transacao.Transacao, error)

	Finalizar(ctx context.Context, t transacao.Transacao) error

	ReivindicarCobranca(ctx context.Context, id string, agora time.Time) (bool, error)

	LiberarCobranca(ctx context.Context, id string, agora time.Time) error

	MarcarAnunciado(ctx context.Context, id string, agora time.Time) error

	// RegistrarSessaoCancelada guarda a sessão como cancelada e cancela, na
	// mesma transação, as transações dela que ainda esperam a forma de pagamento,
	// devolvendo-as. Repetir a chamada não cancela nada de novo.
	RegistrarSessaoCancelada(ctx context.Context, sessaoID string, agora time.Time) ([]transacao.Transacao, error)

	SessaoCancelada(ctx context.Context, sessaoID string) (bool, error)

	// PagasDeSessoesCanceladas lista as transações pagas, ainda não
	// reivindicadas para estorno, de sessões canceladas.
	PagasDeSessoesCanceladas(ctx context.Context, limite int) ([]transacao.Transacao, error)

	ReivindicarEstorno(ctx context.Context, id string, agora time.Time) (bool, error)

	LiberarEstorno(ctx context.Context, id string, agora time.Time) error

	// ConcluirEstorno grava t (já ESTORNADO) se ela ainda estiver paga e
	// reivindicada; senão devolve ErrJaFinalizada.
	ConcluirEstorno(ctx context.Context, t transacao.Transacao) error
}

type Cobranca struct {
	TransacaoID    string
	ReservaID      string
	ValorTotal     string
	FormaPagamento transacao.FormaPagamento
}

type DesfechoCobranca int

const (
	Aprovada DesfechoCobranca = iota
	Recusada
	Indeterminada
)

type ResultadoCobranca struct {
	Desfecho DesfechoCobranca
	Codigo   string
	Motivo   transacao.Motivo
}

type Estorno struct {
	TransacaoID   string
	CodigoGateway string
	ValorTotal    string
}

type ResultadoEstorno struct {
	Codigo string
}

type Adquirente interface {
	Cobrar(ctx context.Context, c Cobranca) (ResultadoCobranca, error)
	// Estornar devolve um pagamento aprovado. Erro = estorno não feito; a
	// varredura tenta de novo.
	Estornar(ctx context.Context, e Estorno) (ResultadoEstorno, error)
}

type Fato struct {
	RoutingKey string
	MessageID  string
	Payload    []byte
}

type Publicador interface {
	Publicar(ctx context.Context, f Fato) error
}
