package usecase

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/oseias/ingressos-golang/notificacao/internal/domain/aviso"
	"github.com/oseias/ingressos-golang/notificacao/internal/domain/ingresso"
)

// RegistrarEstorno consome pagamento.estornado: o ingresso da reserva fica
// CANCELADO (UTILIZADO não muda) e o dono recebe um aviso de estorno, uma vez.
// Se o estorno chega antes do pagamento.sucesso, o ingresso é criado já
// cancelado, e a emissão que vier depois não faz nada.
type RegistrarEstorno struct {
	Ingressos   Ingressos
	Avisos      Avisos
	Notificador Notificador
	PrazoAviso  time.Duration
	Assinador   Assinador
	Relogio     Relogio
	IDs         GeradorID
}

func (u RegistrarEstorno) ExecutarCorpo(ctx context.Context, corpo []byte) (Desfecho, error) {
	var e struct {
		Anuncio
		EstornadoEm string `json:"estornado_em"`
	}
	if err := json.Unmarshal(corpo, &e); err != nil {
		return Quarentena, fmt.Errorf("%w: json ilegível: %w", ErrAnuncioInvalido, err)
	}
	a := e.Anuncio
	a.PagoEm = e.EstornadoEm // o estorno não traz pago_em; o instante exigido é o do estorno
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
	if novo, err = novo.Cancelar(); err != nil {
		return Quarentena, err
	}

	criado, atual, err := u.Ingressos.CriarSeAusente(ctx, novo)
	if err != nil {
		return NovaTentativa, fmt.Errorf("gravar ingresso cancelado: %w", err)
	}
	if !criado && atual.Status == ingresso.Valido {
		if atual, err = u.Ingressos.CancelarPorReserva(ctx, a.ReservaID); err != nil {
			return NovaTentativa, fmt.Errorf("cancelar ingresso: %w", err)
		}
	}

	jaAvisado, err := u.Avisos.ExisteDoTipo(ctx, atual.ID, aviso.Estorno)
	if err != nil {
		return NovaTentativa, fmt.Errorf("consultar avisos: %w", err)
	}
	if !jaAvisado {
		av := avisador{Avisos: u.Avisos, Notificador: u.Notificador, PrazoAviso: u.PrazoAviso, Relogio: u.Relogio, IDs: u.IDs}
		av.avisar(ctx, atual, aviso.Estorno)
	}
	return Confirmar, nil
}
