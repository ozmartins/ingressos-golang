package transacao

import (
	"errors"
	"time"
)

type Status string

const (
	AguardandoForma     Status = "AGUARDANDO_FORMA"
	Processando         Status = "PROCESSANDO"
	Pago                Status = "PAGO"
	Recusado            Status = "RECUSADO"
	Cancelado           Status = "CANCELADO"
	PendenteVerificacao Status = "PENDENTE_VERIFICACAO"
	// Estornado: pago e devolvido ao cliente porque a sessão foi cancelada.
	Estornado Status = "ESTORNADO"
)

type Motivo string

const (
	MotivoReservaExpirada    Motivo = "RESERVA_EXPIRADA"
	MotivoSaldoInsuficiente  Motivo = "SALDO_INSUFICIENTE"
	MotivoCartaoRecusado     Motivo = "CARTAO_RECUSADO"
	MotivoRecusadoAdquirente Motivo = "RECUSADO_PELO_ADQUIRENTE"
	MotivoSessaoCancelada    Motivo = "SESSAO_CANCELADA"
)

type FormaPagamento string

const (
	PIX           FormaPagamento = "PIX"
	CartaoCredito FormaPagamento = "CARTAO_CREDITO"
)

func FormaReconhecida(f FormaPagamento) bool {
	return f == PIX || f == CartaoCredito
}

var (
	ErrTransicaoInvalida = errors.New("transacao: transição inválida a partir de estado terminal")
	ErrFormaJaEscolhida  = errors.New("transacao: forma de pagamento já escolhida")
	ErrReservaExpirada   = errors.New("transacao: prazo da reserva vencido")
	ErrFormaDesconhecida = errors.New("transacao: forma de pagamento desconhecida")
	ErrAnuncioInvalido   = errors.New("transacao: estado não é anunciável")
	ErrSessaoCancelada   = errors.New("transacao: a sessão da reserva foi cancelada")
)

type Transacao struct {
	ID                     string
	ReservaID              string
	UsuarioID              string
	ValorTotal             string
	FormaPagamento         FormaPagamento
	Status                 Status
	CodigoTransacaoGateway string
	MotivoFalha            Motivo
	CobrancaEmitida        bool
	ResultadoAnunciado     bool
	ExpiraEm               time.Time
	PagoEm                 *time.Time
	EstornadoEm            *time.Time
	CriadoEm               time.Time
	AtualizadoEm           time.Time
	// RequestID é o id de correlação da requisição que originou a reserva;
	// a cobrança roda depois, e ele é restaurado para os logs e os fatos.
	RequestID string
	// SessaoID e Poltronas descrevem o que a reserva comprou. Não influem na
	// cobrança: são repassados no fato de sucesso para a emissão do ingresso.
	// Vazios em transações de anúncios antigos, que não os traziam.
	SessaoID  string
	Poltronas []string
}

func Nova(id, reservaID, usuarioID, valor string, expiraEm, agora time.Time) Transacao {
	return Transacao{
		ID:           id,
		ReservaID:    reservaID,
		UsuarioID:    usuarioID,
		ValorTotal:   valor,
		Status:       AguardandoForma,
		ExpiraEm:     expiraEm,
		CriadoEm:     agora,
		AtualizadoEm: agora,
	}
}

func (t *Transacao) EscolherForma(f FormaPagamento, agora time.Time) error {
	if t.Status != AguardandoForma {
		if t.Status == Processando || t.Status.Final() {
			return ErrFormaJaEscolhida
		}
		return ErrTransicaoInvalida
	}
	if !FormaReconhecida(f) {
		return ErrFormaDesconhecida
	}
	if Expirada(t.ExpiraEm, agora) {
		return ErrReservaExpirada
	}

	t.FormaPagamento = f
	t.Status = Processando
	t.AtualizadoEm = agora
	return nil
}

func (s Status) Final() bool { return s != AguardandoForma && s != Processando }

func (s Status) Anunciavel() bool {
	return s == Pago || s == Recusado || s == Cancelado || s == Estornado
}

func Expirada(expiraEm, agora time.Time) bool {
	return !agora.Before(expiraEm)
}

func (t *Transacao) Aprovar(codigoGateway string, agora time.Time) error {
	if t.Status.Final() {
		return ErrTransicaoInvalida
	}
	t.Status = Pago
	t.CodigoTransacaoGateway = codigoGateway
	pago := agora
	t.PagoEm = &pago
	t.AtualizadoEm = agora
	return nil
}

func (t *Transacao) Recusar(motivo Motivo, agora time.Time) error {
	if t.Status.Final() {
		return ErrTransicaoInvalida
	}
	t.Status = Recusado
	t.MotivoFalha = motivo
	t.AtualizadoEm = agora
	return nil
}

func (t *Transacao) Cancelar(motivo Motivo, agora time.Time) error {
	if t.Status.Final() {
		return ErrTransicaoInvalida
	}
	t.Status = Cancelado
	t.MotivoFalha = motivo
	t.AtualizadoEm = agora
	return nil
}

// Estornar devolve uma transação paga. O estorno é um resultado novo a anunciar
// (pagamento.estornado), então resultado_anunciado volta a false.
func (t *Transacao) Estornar(agora time.Time) error {
	if t.Status != Pago {
		return ErrTransicaoInvalida
	}
	t.Status = Estornado
	t.MotivoFalha = MotivoSessaoCancelada
	estornado := agora
	t.EstornadoEm = &estornado
	t.ResultadoAnunciado = false
	t.AtualizadoEm = agora
	return nil
}

func (t *Transacao) MarcarPendenteVerificacao(agora time.Time) error {
	if t.Status.Final() {
		return ErrTransicaoInvalida
	}
	t.Status = PendenteVerificacao
	t.AtualizadoEm = agora
	return nil
}

func (t *Transacao) MarcarAnunciado(agora time.Time) error {
	if !t.Status.Anunciavel() {
		return ErrAnuncioInvalido
	}
	t.ResultadoAnunciado = true
	t.AtualizadoEm = agora
	return nil
}

func (t Transacao) SeguroRetomar() bool {
	return t.Status == Processando && !t.CobrancaEmitida
}

func (t Transacao) AnuncioPendente() bool {
	return t.Status.Anunciavel() && !t.ResultadoAnunciado
}
