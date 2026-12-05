package usecase

import (
	"context"
	"testing"

	"github.com/oseias/ingressos-golang/notificacao/internal/domain/aviso"
)

func TestEmissaoRegistraAvisoDoTipoEmissao(t *testing.T) {
	c := montar(t)
	if _, err := c.caso.Executar(context.Background(), anuncioValido()); err != nil {
		t.Fatal(err)
	}
	regs := c.avi.todos()
	if len(regs) != 1 || regs[0].Tipo != aviso.Emissao {
		t.Fatalf("esperava 1 aviso EMISSAO, veio %+v", regs)
	}
	if got := c.notif.tiposAvisados(); len(got) != 1 || got[0] != aviso.Emissao {
		t.Fatalf("o notificador devia receber EMISSAO, veio %v", got)
	}
}
