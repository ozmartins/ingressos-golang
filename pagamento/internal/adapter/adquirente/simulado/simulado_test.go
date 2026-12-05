package simulado

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/oseias/ingressos-golang/pagamento/internal/usecase"
)

func TestEstornarDevolveCodigo(t *testing.T) {
	res, err := Adquirente{}.Estornar(context.Background(), usecase.Estorno{TransacaoID: "t-1", ValorTotal: "42.13"})
	if err != nil || !strings.HasPrefix(res.Codigo, "sim-est-") {
		t.Fatalf("esperava código sim-est-*, veio %q / %v", res.Codigo, err)
	}
}

func TestEstornarIndisponivel(t *testing.T) {
	if _, err := (Adquirente{Indisponivel: true}).Estornar(context.Background(), usecase.Estorno{}); !errors.Is(err, ErrIndisponivel) {
		t.Fatalf("esperava ErrIndisponivel, veio %v", err)
	}
}
