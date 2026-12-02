// Package middleware reúne os middlewares HTTP do catálogo: autenticação, autorização e recuperação de pânico.
package middleware

import (
	"context"

	"net/http"
	"strings"

	"github.com/oseias/ingressos-golang/catalogo/internal/adapter/identidade"
)

type chaveContexto string

const (
	chaveUsuario    chaveContexto = "usuario_id"
	chaveIdentidade chaveContexto = "identidade"
)

// IdentidadeDoContexto devolve a identidade autenticada (com permissões).
func IdentidadeDoContexto(ctx context.Context) (identidade.Identidade, bool) {
	id, ok := ctx.Value(chaveIdentidade).(identidade.Identidade)
	return id, ok
}

// Autorizacao exige que a identidade já autenticada tenha a permissão; senão
// chama aoNegar (resposta 403, distinta do 401 de quem nem se autenticou).
// Deve rodar depois de Autenticacao.
func Autorizacao(permissao string, aoNegar func(http.ResponseWriter, *http.Request, string)) func(http.Handler) http.Handler {
	return func(prox http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			id, ok := IdentidadeDoContexto(r.Context())
			if !ok || !id.Tem(permissao) {
				aoNegar(w, r, "A credencial é válida, mas não concede permissão para esta operação.")
				return
			}
			prox.ServeHTTP(w, r)
		})
	}
}

func UsuarioDoContexto(ctx context.Context) string {
	v, _ := ctx.Value(chaveUsuario).(string)
	return v
}

type VerificadorDeCredencial interface {
	Verificar(ctx context.Context, token string) (identidade.Identidade, error)
}

func Autenticacao(v VerificadorDeCredencial, aoRecusar func(http.ResponseWriter, *http.Request, string)) func(http.Handler) http.Handler {
	return func(prox http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			token, ok := tokenDoCabecalho(r)

			if !ok {
				aoRecusar(w, r, "Credencial ausente ou malformada.")
				return
			}

			id, err := v.Verificar(r.Context(), token)

			if err != nil {
				aoRecusar(w, r, "Credencial inválida ou expirada.")
				return
			}

			ctx := context.WithValue(r.Context(), chaveUsuario, id.UsuarioID)
			ctx = context.WithValue(ctx, chaveIdentidade, id)
			prox.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func tokenDoCabecalho(r *http.Request) (string, bool) {
	cabecalho := r.Header.Get("Authorization")
	if cabecalho == "" {
		return "", false
	}
	partes := strings.SplitN(cabecalho, " ", 2)
	if len(partes) != 2 || !strings.EqualFold(partes[0], "Bearer") || strings.TrimSpace(partes[1]) == "" {
		return "", false
	}
	return strings.TrimSpace(partes[1]), true
}
