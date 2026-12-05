package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	adaptamqp "github.com/oseias/ingressos-golang/notificacao/internal/adapter/amqp"
	"github.com/oseias/ingressos-golang/notificacao/internal/adapter/codigo"
	adapthttp "github.com/oseias/ingressos-golang/notificacao/internal/adapter/http"
	"github.com/oseias/ingressos-golang/notificacao/internal/adapter/notificador/simulado"
	"github.com/oseias/ingressos-golang/notificacao/internal/adapter/postgres"
	"github.com/oseias/ingressos-golang/notificacao/internal/adapter/sistema"
	"github.com/oseias/ingressos-golang/notificacao/internal/platform/config"
	"github.com/oseias/ingressos-golang/notificacao/internal/platform/health"
	"github.com/oseias/ingressos-golang/notificacao/internal/platform/obs"
	"github.com/oseias/ingressos-golang/notificacao/internal/platform/ratelimit"
	"github.com/oseias/ingressos-golang/notificacao/internal/platform/retry"
	"github.com/oseias/ingressos-golang/notificacao/internal/usecase"
	amqp "github.com/rabbitmq/amqp091-go"
)

func main() {
	// `<serviço> healthcheck <url>`: sonda usada pelo HEALTHCHECK do compose.
	if len(os.Args) > 1 && os.Args[1] == "healthcheck" {
		if len(os.Args) != 3 {
			fmt.Fprintln(os.Stderr, "uso: healthcheck <url>")
			os.Exit(2)
		}
		if err := health.SondarURL(os.Args[2]); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		return
	}
	if err := executar(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func executar() error {
	cfg, err := config.Carregar()
	if err != nil {
		return err
	}

	ctx, parar := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer parar()

	telemetria, err := obs.Iniciar(ctx, "notificacao")
	if err != nil {
		return fmt.Errorf("observabilidade: %w", err)
	}
	defer func() {
		ctxDescarga, cancelar := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancelar()
		_ = telemetria.Desligar(ctxDescarga)
	}()
	pararMetricas := obs.ServirMetricas(obs.EnderecoMetricas())
	defer func() {
		ctxDesligar, cancelar := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancelar()
		_ = pararMetricas(ctxDesligar)
	}()

	assinador, err := codigo.NovoAssinador(cfg.IngressoQRSegredo)
	if err != nil {
		return err
	}

	// O Postgres pode ainda estar subindo: espera com backoff (~1 min) antes de desistir.
	var banco *postgres.Banco
	err = retry.Executar(ctx, "conectar ao postgres", retry.Dependencia, func() (e error) {
		tentativa, cancelarTentativa := context.WithTimeout(ctx, 10*time.Second)
		defer cancelarTentativa()
		banco, e = postgres.Conectar(tentativa, cfg.DatabaseURL)
		return e
	})
	if err != nil {
		return err
	}
	defer banco.Fechar()

	var conexao *amqp.Connection
	err = retry.Executar(ctx, "conectar ao broker", retry.Dependencia, func() (e error) {
		conexao, e = amqp.Dial(cfg.AMQPURL)
		return e
	})
	if err != nil {
		return fmt.Errorf("conectar ao broker: %w", err)
	}
	defer func() { _ = conexao.Close() }()

	canal, err := conexao.Channel()
	if err != nil {
		return fmt.Errorf("abrir canal: %w", err)
	}
	defer func() { _ = canal.Close() }()

	topologia := adaptamqp.Topologia{
		Exchange: cfg.AMQPExchange, ExchangeDLX: cfg.AMQPExchangeDLX,
		Fila: cfg.AMQPFila, FilaDLQ: cfg.AMQPFilaDLQ,
		Binding: "pagamento.sucesso", LimiteEntregas: cfg.AMQPLimiteEntregas,
	}
	if err := topologia.Declarar(canal); err != nil {
		return err
	}
	for _, outra := range []adaptamqp.Topologia{
		{Exchange: cfg.AMQPExchange, ExchangeDLX: cfg.AMQPExchangeDLX,
			Fila: cfg.AMQPFilaSessaoCancelada, FilaDLQ: cfg.AMQPFilaSessaoCanceladaDLQ,
			Binding: "sessao.cancelada", LimiteEntregas: cfg.AMQPLimiteEntregas},
		{Exchange: cfg.AMQPExchange, ExchangeDLX: cfg.AMQPExchangeDLX,
			Fila: cfg.AMQPFilaPagamentoEstornado, FilaDLQ: cfg.AMQPFilaPagamentoEstornadoDLQ,
			Binding: "pagamento.estornado", LimiteEntregas: cfg.AMQPLimiteEntregas},
	} {
		if err := outra.Declarar(canal); err != nil {
			return err
		}
	}

	ingressos := postgres.Ingressos{DB: banco.DB()}
	avisos := postgres.Avisos{DB: banco.DB()}
	notificador := simulado.Notificador{Falhar: cfg.NotificadorModo == config.NotificarFalhar}
	emitir := usecase.EmitirIngresso{
		Ingressos:   ingressos,
		Avisos:      avisos,
		Notificador: notificador,
		PrazoAviso:  cfg.NotificadorTimeout,
		Assinador:   assinador,
		Relogio:     sistema.Relogio{},
		IDs:         sistema.GeradorID{},
	}

	auth, err := adapthttp.NovoAutenticador(cfg.JWKSURL, cfg.JWTIssuer, cfg.JWTAud)
	if err != nil {
		return err
	}

	prontidao := health.NovaProntidao()
	prontidao.Registrar("postgres", banco.Verificar)
	prontidao.Registrar("rabbitmq", func(context.Context) error {
		if conexao.IsClosed() {
			return errors.New("conexão com o broker fechada")
		}
		return nil
	})

	api := &adapthttp.API{
		Listagem:  usecase.ListarIngressos{Ingressos: ingressos},
		Validacao: usecase.ValidarIngresso{Ingressos: ingressos, Assinador: assinador, Relogio: sistema.Relogio{}},
		Auth:      auth, Prontidao: prontidao,
		TaxaValidacao: ratelimit.Novo(float64(cfg.RateLimitRPS), cfg.RateLimitBurst),
	}

	servidor := &http.Server{
		Addr:              ":" + cfg.PortaHTTP,
		Handler:           api.Rotas(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	// Cada consumidor tem o próprio canal: o prefetch (Qos) é por canal.
	consumidores := []*adaptamqp.Consumidor{{
		Canal: canal, Fila: cfg.AMQPFila, Prefetch: cfg.AMQPPrefetch,
		Caso: emitir,
	}}
	for fila, caso := range map[string]adaptamqp.Caso{
		cfg.AMQPFilaSessaoCancelada: usecase.CancelarIngressosDaSessao{
			Ingressos: ingressos, Avisos: avisos, Notificador: notificador,
			PrazoAviso: cfg.NotificadorTimeout, Relogio: sistema.Relogio{}, IDs: sistema.GeradorID{},
		},
		cfg.AMQPFilaPagamentoEstornado: usecase.RegistrarEstorno{
			Ingressos: ingressos, Avisos: avisos, Notificador: notificador,
			PrazoAviso: cfg.NotificadorTimeout, Assinador: assinador,
			Relogio: sistema.Relogio{}, IDs: sistema.GeradorID{},
		},
	} {
		canalFila, err := conexao.Channel()
		if err != nil {
			return fmt.Errorf("abrir canal: %w", err)
		}
		defer func() { _ = canalFila.Close() }()
		consumidores = append(consumidores, &adaptamqp.Consumidor{
			Canal: canalFila, Fila: fila, Prefetch: cfg.AMQPPrefetch, Caso: caso,
		})
	}

	erros := make(chan error, 1+len(consumidores))
	slog.Info("notificacao no ar", "http", servidor.Addr, "metricas", obs.EnderecoMetricas())
	go func() {
		if err := servidor.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			erros <- fmt.Errorf("servidor http: %w", err)
		}
	}()
	for _, consumidor := range consumidores {
		go func() {
			if err := consumidor.Consumir(ctx); err != nil && !errors.Is(err, context.Canceled) {
				erros <- fmt.Errorf("consumidor amqp %s: %w", consumidor.Fila, err)
			}
		}()
	}

	select {
	case err := <-erros:
		return err
	case <-ctx.Done():
	}

	desligar, cancelarDesligamento := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancelarDesligamento()
	return servidor.Shutdown(desligar)
}
