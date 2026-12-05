package health

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestSondarURLAceitaSo2xx(t *testing.T) {
	status := http.StatusOK
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(status) }))
	defer srv.Close()

	if err := SondarURL(srv.URL); err != nil {
		t.Fatalf("200 deveria passar: %v", err)
	}
	status = http.StatusServiceUnavailable
	if err := SondarURL(srv.URL); err == nil {
		t.Fatal("503 deveria falhar")
	}
	srv.Close()
	if err := SondarURL(srv.URL); err == nil {
		t.Fatal("conexão recusada deveria falhar")
	}
}

func TestSondarURLRespeitaOPrazo(t *testing.T) {
	liberar := make(chan struct{})
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		select {
		case <-liberar:
		case <-r.Context().Done():
		}
	}))
	defer srv.Close()
	defer close(liberar)

	inicio := time.Now()
	if err := sondar(srv.URL, 100*time.Millisecond); err == nil {
		t.Fatal("servidor que não responde deveria estourar o prazo")
	}
	if decorrido := time.Since(inicio); decorrido > 2*time.Second {
		t.Fatalf("a sonda demorou %v; o prazo de 100ms não foi respeitado", decorrido)
	}
}
