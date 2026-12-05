//go:build integration

package integration

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/oseias/ingressos-golang/notificacao/internal/domain/aviso"
	"github.com/oseias/ingressos-golang/notificacao/internal/domain/ingresso"
)

func TestAvisoGravaTipoEConsultaPorTipo(t *testing.T) {
	a := subirAmbiente(t)
	ctx := context.Background()
	agora := time.Now().UTC()
	id := uuid.NewString()
	ing, err := ingresso.Novo(id, uuid.NewString(), uuid.NewString(), a.Assinador.Gerar(id), agora)
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := a.Ingressos.CriarSeAusente(ctx, ing); err != nil {
		t.Fatal(err)
	}
	if err := a.Avisos.Registrar(ctx, aviso.NovoEnviado(uuid.NewString(), ing.ID, ing.UsuarioID, aviso.Cancelamento, aviso.Email, agora)); err != nil {
		t.Fatal(err)
	}

	var tipo string
	if err := a.Banco.SQL().QueryRowContext(ctx,
		`SELECT tipo FROM registros_notificacao WHERE ingresso_id = $1`, ing.ID).Scan(&tipo); err != nil {
		t.Fatal(err)
	}
	if tipo != "CANCELAMENTO" {
		t.Fatalf("tipo gravado = %q, queria CANCELAMENTO", tipo)
	}
	if ok, err := a.Avisos.ExisteDoTipo(ctx, ing.ID, aviso.Cancelamento); err != nil || !ok {
		t.Fatalf("ExisteDoTipo(CANCELAMENTO) = %v / %v", ok, err)
	}
	if ok, _ := a.Avisos.ExisteDoTipo(ctx, ing.ID, aviso.Estorno); ok {
		t.Fatal("não há aviso de ESTORNO para o ingresso")
	}
}
