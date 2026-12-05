package aviso

import (
	"errors"
	"time"
)

type Canal string

const (
	Email Canal = "EMAIL"
	Push  Canal = "PUSH"
	SMS   Canal = "SMS"
)

// Tipo diz do que o aviso trata: a emissão do ingresso, o cancelamento dele
// (sessão cancelada) ou o estorno do pagamento.
type Tipo string

const (
	Emissao      Tipo = "EMISSAO"
	Cancelamento Tipo = "CANCELAMENTO"
	Estorno      Tipo = "ESTORNO"
)

type Desfecho string

const (
	Enviado Desfecho = "ENVIADO"
	Falha   Desfecho = "FALHA"
)

var ErrDetalheObrigatorio = errors.New("aviso: registro de falha exige detalhe")

type Registro struct {
	ID         string
	IngressoID string
	UsuarioID  string
	Tipo       Tipo
	Canal      Canal
	Desfecho   Desfecho
	Detalhes   string
	EnviadoEm  time.Time
}

func NovoEnviado(id, ingressoID, usuarioID string, tipo Tipo, canal Canal, agora time.Time) Registro {
	return Registro{
		ID: id, IngressoID: ingressoID, UsuarioID: usuarioID, Tipo: tipo,
		Canal: canal, Desfecho: Enviado, EnviadoEm: agora,
	}
}

func NovoFalho(id, ingressoID, usuarioID string, tipo Tipo, canal Canal, detalhes string, agora time.Time) (Registro, error) {
	if detalhes == "" {
		return Registro{}, ErrDetalheObrigatorio
	}
	return Registro{
		ID: id, IngressoID: ingressoID, UsuarioID: usuarioID, Tipo: tipo,
		Canal: canal, Desfecho: Falha, Detalhes: detalhes, EnviadoEm: agora,
	}, nil
}

func (r Registro) PendenteDeReenvio() bool { return r.Desfecho == Falha }
