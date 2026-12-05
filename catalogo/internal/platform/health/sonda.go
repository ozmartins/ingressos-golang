package health

import (
	"context"
	"fmt"
	"net/http"
	"time"
)

// timeoutSonda é o prazo total da sonda: conexão, envio e leitura da resposta.
const timeoutSonda = 3 * time.Second

// SondarURL faz um GET na URL e devolve erro se a resposta não for 2xx. Alimenta o
// subcomando `healthcheck` do binário: a imagem é distroless (sem shell, curl
// nem wget), então o HEALTHCHECK do compose chama o próprio serviço.
func SondarURL(url string) error {
	return sondar(url, timeoutSonda)
}

// sondar aplica o prazo duas vezes: no context da requisição e no http.Client,
// para que nenhuma chamada de saída dependa de um timeout implícito.
func sondar(url string, timeout time.Duration) error {
	ctx, cancelar := context.WithTimeout(context.Background(), timeout)
	defer cancelar()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return fmt.Errorf("montar sonda de %s: %w", url, err)
	}
	cliente := &http.Client{Timeout: timeout}
	resp, err := cliente.Do(req)
	if err != nil {
		return err
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode < 200 || resp.StatusCode > 299 {
		return fmt.Errorf("%s respondeu %d", url, resp.StatusCode)
	}
	return nil
}
