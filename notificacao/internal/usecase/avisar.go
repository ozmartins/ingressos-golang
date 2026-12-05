package usecase

import (
	"context"
	"log/slog"
	"time"

	"github.com/oseias/ingressos-golang/notificacao/internal/domain/aviso"
	"github.com/oseias/ingressos-golang/notificacao/internal/domain/ingresso"
)

// avisador envia um aviso ao dono do ingresso e registra o desfecho. O aviso é
// secundário: falhar nele nunca desfaz o que o caso de uso já gravou.
type avisador struct {
	Avisos      Avisos
	Notificador Notificador
	PrazoAviso  time.Duration
	Relogio     Relogio
	IDs         GeradorID
}

func (a avisador) avisar(ctx context.Context, ing ingresso.Ingresso, tipo aviso.Tipo) {
	agora := a.Relogio.Agora()
	canal := a.Notificador.Canal()

	ctxAviso := ctx
	if a.PrazoAviso > 0 {
		var cancelar context.CancelFunc
		ctxAviso, cancelar = context.WithTimeout(ctx, a.PrazoAviso)
		defer cancelar()
	}

	var reg aviso.Registro
	if err := a.Notificador.Avisar(ctxAviso, ing, tipo); err != nil {
		detalhes := err.Error()
		if detalhes == "" {
			detalhes = "falha sem detalhe"
		}
		var errReg error
		reg, errReg = aviso.NovoFalho(a.IDs.Novo(), ing.ID, ing.UsuarioID, tipo, canal, detalhes, agora)
		if errReg != nil {
			return
		}
	} else {
		reg = aviso.NovoEnviado(a.IDs.Novo(), ing.ID, ing.UsuarioID, tipo, canal, agora)
	}
	if err := a.Avisos.Registrar(ctx, reg); err != nil {
		slog.WarnContext(ctx, "falha ao registrar aviso do ingresso",
			"ingresso_id", ing.ID, "tipo", string(tipo), "erro", err)
	}
}
