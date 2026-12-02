package usecase

import (
	"context"
	"log/slog"
	"time"
)

// marcarPrazo registra a expiração da reserva no índice. A falha é tolerada
// (o índice só acelera a liberação; a fonte de verdade é o PostgreSQL), mas
// fica registrada em log para não passar em silêncio.
func marcarPrazo(ctx context.Context, p IndiceDePrazo, reservaID string, expiraEm time.Time) {
	if p == nil {
		return
	}
	if err := p.Marcar(ctx, reservaID, expiraEm); err != nil {
		slog.WarnContext(ctx, "falha ao marcar prazo da reserva no índice",
			"reserva_id", reservaID, "erro", err)
	}
}

// liberarPrazo remove a reserva do índice de expiração, com a mesma tolerância
// e o mesmo registro de falha de marcarPrazo.
func liberarPrazo(ctx context.Context, p IndiceDePrazo, reservaID string) {
	if p == nil {
		return
	}
	if err := p.Liberar(ctx, reservaID); err != nil {
		slog.WarnContext(ctx, "falha ao liberar prazo da reserva no índice",
			"reserva_id", reservaID, "erro", err)
	}
}
