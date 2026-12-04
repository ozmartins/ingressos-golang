package usecase

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strconv"
	"time"

	"github.com/oseias/ingressos-golang/notificacao/internal/domain/aviso"
	"github.com/oseias/ingressos-golang/notificacao/internal/domain/ingresso"
)

type Anuncio struct {
	TransacaoID string `json:"transacao_id"`
	ReservaID   string `json:"reserva_id"`
	UsuarioID   string `json:"usuario_id"`
	PagoEm      string `json:"pago_em"`
	// Opcionais: descrevem o ingresso na listagem; não entram na emissão em si.
	SessaoID     string      `json:"sessao_id"`
	PoltronasIDs []string    `json:"poltronas_ids"`
	ValorTotal   json.Number `json:"valor_total"`
}

type Desfecho int

const (
	Confirmar Desfecho = iota
	Quarentena
	NovaTentativa
)

func (d Desfecho) String() string {
	switch d {
	case Confirmar:
		return "confirmado"
	case Quarentena:
		return "quarentena"
	default:
		return "nova_tentativa"
	}
}

var ErrAnuncioInvalido = errors.New("usecase: anúncio inválido")

type EmitirIngresso struct {
	Ingressos   Ingressos
	Avisos      Avisos
	Notificador Notificador
	PrazoAviso  time.Duration
	Assinador   Assinador
	Relogio     Relogio
	IDs         GeradorID
}

func (u EmitirIngresso) Executar(ctx context.Context, a Anuncio) (Desfecho, error) {
	if err := validar(a); err != nil {
		return Quarentena, err
	}

	id := u.IDs.Novo()
	novo, err := ingresso.Novo(id, a.ReservaID, a.UsuarioID, u.Assinador.Gerar(id), u.Relogio.Agora())
	if err != nil {
		return Quarentena, fmt.Errorf("%w: %w", ErrAnuncioInvalido, err)
	}
	novo.SessaoID = a.SessaoID
	novo.Poltronas = a.PoltronasIDs
	novo.ValorTotal = a.ValorTotal.String()

	criado, atual, err := u.Ingressos.CriarSeAusente(ctx, novo)
	if err != nil {
		return NovaTentativa, fmt.Errorf("gravar ingresso: %w", err)
	}
	if !criado {
		return Confirmar, nil
	}

	u.avisar(ctx, atual)

	return Confirmar, nil
}

func (u EmitirIngresso) avisar(ctx context.Context, ing ingresso.Ingresso) {
	agora := u.Relogio.Agora()
	canal := u.Notificador.Canal()

	var reg aviso.Registro
	ctxAviso := ctx
	if u.PrazoAviso > 0 {
		var cancelar context.CancelFunc
		ctxAviso, cancelar = context.WithTimeout(ctx, u.PrazoAviso)
		defer cancelar()
	}

	if err := u.Notificador.Avisar(ctxAviso, ing); err != nil {
		detalhes := err.Error()
		if detalhes == "" {
			detalhes = "falha sem detalhe"
		}
		var errReg error
		reg, errReg = aviso.NovoFalho(u.IDs.Novo(), ing.ID, ing.UsuarioID, canal, detalhes, agora)
		if errReg != nil {
			return
		}
	} else {
		reg = aviso.NovoEnviado(u.IDs.Novo(), ing.ID, ing.UsuarioID, canal, agora)
	}
	if err := u.Avisos.Registrar(ctx, reg); err != nil {
		// O aviso é secundário: o ingresso já foi emitido. Só registra a falha.
		slog.WarnContext(ctx, "falha ao registrar aviso do ingresso",
			"ingresso_id", ing.ID, "erro", err)
	}
}

func validar(a Anuncio) error {
	for _, c := range []struct {
		nome, valor string
	}{
		{"reserva_id", a.ReservaID},
		{"usuario_id", a.UsuarioID},
		{"transacao_id", a.TransacaoID},
	} {
		if c.valor == "" {
			return fmt.Errorf("%w: %s ausente", ErrAnuncioInvalido, c.nome)
		}
		if !uuidBemFormado(c.valor) {
			return fmt.Errorf("%w: %s malformado", ErrAnuncioInvalido, c.nome)
		}
	}
	if a.SessaoID != "" && !uuidBemFormado(a.SessaoID) {
		return fmt.Errorf("%w: sessao_id malformado", ErrAnuncioInvalido)
	}
	if v := a.ValorTotal.String(); v != "" {
		if f, err := strconv.ParseFloat(v, 64); err != nil || f <= 0 {
			return fmt.Errorf("%w: valor_total inválido", ErrAnuncioInvalido)
		}
	}
	if a.PagoEm == "" {
		return fmt.Errorf("%w: pago_em ausente", ErrAnuncioInvalido)
	}
	if _, err := time.Parse(time.RFC3339, a.PagoEm); err != nil {
		return fmt.Errorf("%w: pago_em fora do RFC 3339", ErrAnuncioInvalido)
	}
	return nil
}

func uuidBemFormado(s string) bool {
	if len(s) != 36 {
		return false
	}
	for i, r := range s {
		switch i {
		case 8, 13, 18, 23:
			if r != '-' {
				return false
			}
		default:
			if (r < '0' || r > '9') && (r < 'a' || r > 'f') && (r < 'A' || r > 'F') {
				return false
			}
		}
	}
	return true
}

func DecodificarAnuncio(corpo []byte) (Anuncio, error) {
	var a Anuncio
	if err := json.Unmarshal(corpo, &a); err != nil {
		return Anuncio{}, fmt.Errorf("%w: json ilegível: %w", ErrAnuncioInvalido, err)
	}
	return a, nil
}
