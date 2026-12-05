package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

type Config struct {
	PortaHTTP string

	DatabaseURL string

	AMQPURL         string
	AMQPExchange    string
	AMQPExchangeDLX string
	AMQPFila        string
	AMQPFilaDLQ     string

	AMQPFilaSessaoCancelada       string
	AMQPFilaSessaoCanceladaDLQ    string
	AMQPFilaPagamentoEstornado    string
	AMQPFilaPagamentoEstornadoDLQ string

	AMQPPrefetch       int
	AMQPLimiteEntregas int

	IngressoQRSegredo string

	JWKSURL   string
	JWTIssuer string
	JWTAud    string

	NotificadorModo    string
	NotificadorTimeout time.Duration

	// Limite de taxa de /validar, por IP: fichas por segundo e rajada.
	RateLimitRPS   int
	RateLimitBurst int
}

const (
	NotificarEnviar = "enviar"
	NotificarFalhar = "falhar"
)

type faltando []string

func Carregar() (Config, error) {
	var f faltando
	c := Config{
		PortaHTTP:       comPadrao("HTTP_PORT", "8080"),
		AMQPExchange:    comPadrao("AMQP_EXCHANGE", "cinema.eventos"),
		AMQPExchangeDLX: comPadrao("AMQP_EXCHANGE_DLX", "cinema.eventos.dlx"),
		AMQPFila:        comPadrao("AMQP_FILA_PAGAMENTO_SUCESSO", "notificacao.pagamento-sucesso"),
	}
	c.AMQPFilaDLQ = comPadrao("AMQP_FILA_PAGAMENTO_SUCESSO_DLQ", c.AMQPFila+".dlq")
	c.AMQPFilaSessaoCancelada = comPadrao("AMQP_FILA_SESSAO_CANCELADA", "notificacao.sessao-cancelada")
	c.AMQPFilaSessaoCanceladaDLQ = comPadrao("AMQP_FILA_SESSAO_CANCELADA_DLQ", c.AMQPFilaSessaoCancelada+".dlq")
	c.AMQPFilaPagamentoEstornado = comPadrao("AMQP_FILA_PAGAMENTO_ESTORNADO", "notificacao.pagamento-estornado")
	c.AMQPFilaPagamentoEstornadoDLQ = comPadrao("AMQP_FILA_PAGAMENTO_ESTORNADO_DLQ", c.AMQPFilaPagamentoEstornado+".dlq")

	c.DatabaseURL = obrigatoria("DATABASE_URL", &f)
	c.AMQPURL = obrigatoria("RABBITMQ_URL", &f)
	c.JWKSURL = obrigatoria("JWKS_URL", &f)
	c.JWTIssuer = obrigatoria("JWT_ISSUER", &f)
	c.JWTAud = obrigatoria("JWT_AUDIENCE", &f)
	c.IngressoQRSegredo = obrigatoria("INGRESSO_QR_SEGREDO", &f)

	c.AMQPPrefetch = inteiro("AMQP_PREFETCH", 10, &f)
	c.AMQPLimiteEntregas = inteiro("AMQP_LIMITE_ENTREGAS", 3, &f)
	c.NotificadorModo = enumerada("NOTIFICADOR_MODO", NotificarEnviar,
		[]string{NotificarEnviar, NotificarFalhar}, &f)
	c.NotificadorTimeout = duracao("NOTIFICADOR_TIMEOUT", 10*time.Second, &f)

	c.RateLimitRPS = inteiro("RATE_LIMIT_RPS", 5, &f)
	c.RateLimitBurst = inteiro("RATE_LIMIT_BURST", 20, &f)
	if c.RateLimitRPS <= 0 || c.RateLimitBurst <= 0 {
		f = append(f, "RATE_LIMIT_RPS e RATE_LIMIT_BURST devem ser maiores que zero")
	}

	if c.AMQPPrefetch <= 0 {
		f = append(f, "AMQP_PREFETCH deve ser maior que zero")
	}
	if c.AMQPLimiteEntregas <= 0 {
		f = append(f, "AMQP_LIMITE_ENTREGAS deve ser maior que zero")
	}

	if c.NotificadorTimeout <= 0 {
		f = append(f, "NOTIFICADOR_TIMEOUT deve ser maior que zero")
	}

	if len(f) > 0 {
		return Config{}, fmt.Errorf("configuração inválida:\n  - %s", strings.Join(f, "\n  - "))
	}
	return c, nil
}

func comPadrao(chave, padrao string) string {
	if v := os.Getenv(chave); v != "" {
		return v
	}
	return padrao
}

func obrigatoria(chave string, f *faltando) string {
	v := os.Getenv(chave)
	if v == "" {
		*f = append(*f, chave+" é obrigatória e está ausente")
	}
	return v
}

func inteiro(chave string, padrao int, f *faltando) int {
	v := os.Getenv(chave)
	if v == "" {
		return padrao
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		*f = append(*f, chave+" deve ser um número inteiro, e veio "+strconv.Quote(v))
		return padrao
	}
	return n
}

func enumerada(chave, padrao string, aceitos []string, f *faltando) string {
	v := os.Getenv(chave)
	if v == "" {
		return padrao
	}
	for _, a := range aceitos {
		if v == a {
			return v
		}
	}
	*f = append(*f, chave+" deve ser um de ["+strings.Join(aceitos, ", ")+"], e veio "+strconv.Quote(v))
	return padrao
}

func duracao(chave string, padrao time.Duration, f *faltando) time.Duration {
	v := os.Getenv(chave)
	if v == "" {
		return padrao
	}
	d, err := time.ParseDuration(v)
	if err != nil {
		*f = append(*f, chave+" deve ser uma duração (ex.: 10s), veio "+strconv.Quote(v))
		return padrao
	}
	return d
}
