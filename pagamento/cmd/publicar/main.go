package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"time"

	"github.com/google/uuid"
	amqp "github.com/rabbitmq/amqp091-go"
)

type eventoReservaCriada struct {
	Evento         string      `json:"evento"`
	Versao         int         `json:"versao"`
	OcorridoEm     string      `json:"ocorrido_em"`
	ReservaID      string      `json:"reserva_id"`
	SessaoID       string      `json:"sessao_id"`
	UsuarioID      string      `json:"usuario_id"`
	PoltronasIDs   []string    `json:"poltronas_ids"`
	ValorTotal     json.Number `json:"valor_total"`
	FormaPagamento string      `json:"forma_pagamento"`
	ExpiraEm       string      `json:"expira_em"`
}

func main() {
	var (
		url      = flag.String("amqp", env("RABBITMQ_URL", "amqp://guest:guest@localhost:5672/"), "URL do broker")
		exchange = flag.String("exchange", env("AMQP_EXCHANGE", "cinema.eventos"), "exchange")
		reserva  = flag.String("reserva", "", "UUID da reserva (padrão: gerado)")
		usuario  = flag.String("usuario", "", "UUID da pessoa (padrão: gerado)")
		valor    = flag.String("valor", "84.00", "valor total")
		forma    = flag.String("forma", "PIX", "PIX ou CARTAO_CREDITO")
		expira   = flag.Duration("expira-em", 10*time.Minute, "prazo relativo (negativo = já expirada)")
		rajada   = flag.Int("rajada", 0, "publica N intenções distintas")
		espiar   = flag.String("espiar", "", "em vez de publicar, drena os fatos de uma routing key (ex.: pagamento.sucesso)")
		cancelar = flag.String("sessao-cancelada", "", "em vez de reserva.criada, publica sessao.cancelada desta sessão")
	)
	flag.Parse()

	conexao, err := amqp.Dial(*url)
	if err != nil {
		morrer(err)
	}
	defer func() { _ = conexao.Close() }()

	canal, err := conexao.Channel()
	if err != nil {
		morrer(err)
	}
	if err := canal.Confirm(false); err != nil {
		morrer(err)
	}

	if *espiar != "" {
		if err := espiarFatos(canal, *exchange, *espiar); err != nil {
			morrer(err)
		}
		return
	}

	if *cancelar != "" {
		if err := publicarSessaoCancelada(canal, *exchange, *cancelar); err != nil {
			morrer(err)
		}
		fmt.Printf("sessao.cancelada publicado: sessao=%s\n", *cancelar)
		return
	}

	n := *rajada
	if n <= 0 {
		n = 1
	}
	for i := 0; i < n; i++ {
		r := *reserva
		if r == "" || n > 1 {
			r = uuid.NewString()
		}
		u := *usuario
		if u == "" {
			u = uuid.NewString()
		}
		if err := publicar(canal, *exchange, eventoReservaCriada{
			Evento: "RESERVA_CRIADA", Versao: 1,
			OcorridoEm:     time.Now().UTC().Format(time.RFC3339),
			ReservaID:      r,
			SessaoID:       uuid.NewString(),
			UsuarioID:      u,
			PoltronasIDs:   []string{"A1", "A2"},
			ValorTotal:     json.Number(*valor),
			FormaPagamento: *forma,
			ExpiraEm:       time.Now().UTC().Add(*expira).Format(time.RFC3339),
		}); err != nil {
			morrer(err)
		}
		if n == 1 {
			fmt.Printf("reserva.criada publicado: reserva=%s usuario=%s valor=%s forma=%s\n", r, u, *valor, *forma)
		}
	}
	if n > 1 {
		fmt.Printf("%d intenções publicadas\n", n)
	}
}

func publicar(canal *amqp.Channel, exchange string, e eventoReservaCriada) error {
	return publicarJSON(canal, exchange, "reserva.criada", e.ReservaID, e)
}

func publicarSessaoCancelada(canal *amqp.Channel, exchange, sessaoID string) error {
	return publicarJSON(canal, exchange, "sessao.cancelada", uuid.NewString(), map[string]any{
		"evento": "SESSAO_CANCELADA", "versao": 1,
		"ocorrido_em": time.Now().UTC().Format(time.RFC3339), "sessao_id": sessaoID,
	})
}

func publicarJSON(canal *amqp.Channel, exchange, routingKey, messageID string, v any) error {
	corpo, err := json.Marshal(v)
	if err != nil {
		return err
	}
	conf, err := canal.PublishWithDeferredConfirmWithContext(context.Background(),
		exchange, routingKey, false, false, amqp.Publishing{
			ContentType:  "application/json",
			DeliveryMode: amqp.Persistent,
			MessageId:    messageID,
			Body:         corpo,
		})
	if err != nil {
		return err
	}
	ok, err := conf.WaitContext(context.Background())
	if err != nil {
		return err
	}
	if !ok {
		return fmt.Errorf("broker recusou a publicação")
	}
	return nil
}

func espiarFatos(canal *amqp.Channel, exchange, routingKey string) error {
	q, err := canal.QueueDeclare("", false, true, true, false, nil)
	if err != nil {
		return err
	}
	if err := canal.QueueBind(q.Name, routingKey, exchange, false, nil); err != nil {
		return err
	}
	entregas, err := canal.Consume(q.Name, "", true, true, false, false, nil)
	if err != nil {
		return err
	}
	fmt.Printf("espiando %s por 5s...\n", routingKey)
	limite := time.After(5 * time.Second)
	for {
		select {
		case d := <-entregas:
			fmt.Println(string(d.Body))
		case <-limite:
			return nil
		}
	}
}

func env(k, padrao string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return padrao
}

func morrer(err error) {
	fmt.Fprintln(os.Stderr, "publicar:", err)
	os.Exit(1)
}
