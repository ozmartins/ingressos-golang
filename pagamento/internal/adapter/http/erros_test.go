package http

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/oseias/ingressos-golang/pagamento/internal/domain/shared"
)

// Um erro que não é de negócio nem de infraestrutura conhecida é um defeito do
// serviço: 500, e não 503 (que significa "tente de novo, a dependência caiu").
func TestErroInesperadoDa500NaConsulta(t *testing.T) {
	api := apiCom(repoStub{err: errors.New("estado impossível")})
	w := chamar(t, api, uuid.NewString(), token(t, dona, nil))
	verificarProblema(t, w.Code, w.Body.Bytes(), http.StatusInternalServerError, CodErroInterno)
}

func TestErroInesperadoDa500NaEscolha(t *testing.T) {
	api := apiCom(&repoEscolha{err: errors.New("estado impossível")})
	w := escolher(t, api, uuid.NewString(), token(t, dona, nil), `{"forma_pagamento":"PIX"}`)
	verificarProblema(t, w.Code, w.Body.Bytes(), http.StatusInternalServerError, CodErroInterno)
}

func TestFalhaDeInfraNaEscolhaContinuaDando503(t *testing.T) {
	api := apiCom(&repoEscolha{err: shared.ErrBancoIndisponivel})
	w := escolher(t, api, uuid.NewString(), token(t, dona, nil), `{"forma_pagamento":"PIX"}`)
	verificarProblema(t, w.Code, w.Body.Bytes(), http.StatusServiceUnavailable, CodIndisponivel)
}

func TestEscolhaRejeitaCampoDesconhecidoECorpoGrande(t *testing.T) {
	reserva := uuid.NewString()
	casos := map[string]string{
		"campo desconhecido":    `{"forma_pagamento":"PIX","extra":1}`,
		"corpo acima de 64 KiB": `{"forma_pagamento":"` + strings.Repeat("A", 65*1024) + `"}`,
	}
	for nome, corpo := range casos {
		t.Run(nome, func(t *testing.T) {
			repo := &repoEscolha{t: aguardandoForma(reserva)}
			w := escolher(t, apiCom(repo), reserva, token(t, dona, nil), corpo)
			verificarProblema(t, w.Code, w.Body.Bytes(), http.StatusBadRequest, CodCorpoInvalido)
			if repo.t.FormaPagamento != "" {
				t.Errorf("a escolha foi registrada apesar do corpo recusado: %q", repo.t.FormaPagamento)
			}
		})
	}
}

func verificarProblema(t *testing.T, status int, corpo []byte, esperado int, codigo string) {
	t.Helper()
	if status != esperado {
		t.Fatalf("status = %d, queria %d (corpo: %s)", status, esperado, corpo)
	}
	var p problema
	if err := json.Unmarshal(corpo, &p); err != nil {
		t.Fatalf("corpo não é Problem Details: %v", err)
	}
	if categoria(p.Type) != codigo {
		t.Errorf("tipo = %q, queria %q", categoria(p.Type), codigo)
	}
}
