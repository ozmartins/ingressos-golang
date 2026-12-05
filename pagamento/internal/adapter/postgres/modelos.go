package postgres

import (
	"encoding/json"
	"time"

	"github.com/oseias/ingressos-golang/pagamento/internal/domain/transacao"
)

type transacaoRow struct {
	ID                     string     `gorm:"column:id;primaryKey"`
	ReservaID              string     `gorm:"column:reserva_id"`
	UsuarioID              string     `gorm:"column:usuario_id"`
	ValorTotal             string     `gorm:"column:valor_total"`
	FormaPagamento         *string    `gorm:"column:forma_pagamento"`
	Status                 string     `gorm:"column:status"`
	CodigoTransacaoGateway *string    `gorm:"column:codigo_transacao_gateway"`
	MotivoFalha            *string    `gorm:"column:motivo_falha"`
	CobrancaEmitida        bool       `gorm:"column:cobranca_emitida"`
	ResultadoAnunciado     bool       `gorm:"column:resultado_anunciado"`
	ExpiraEm               time.Time  `gorm:"column:expira_em"`
	PagoEm                 *time.Time `gorm:"column:pago_em"`
	EstornadoEm            *time.Time `gorm:"column:estornado_em"`
	EstornoEmitido         bool       `gorm:"column:estorno_emitido"`
	CriadoEm               time.Time  `gorm:"column:criado_em"`
	AtualizadoEm           time.Time  `gorm:"column:atualizado_em"`
	RequestID              *string    `gorm:"column:request_id"`
	SessaoID               *string    `gorm:"column:sessao_id"`
	// Poltronas guarda a lista como texto JSON (`["A1","A2"]`): só é lida de volta inteira.
	Poltronas *string `gorm:"column:poltronas"`
}

func (transacaoRow) TableName() string { return "transacoes_pagamento" }

func nuloSeVazio(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func vazioSeNulo(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func poltronasParaTexto(p []string) *string {
	if len(p) == 0 {
		return nil
	}
	b, err := json.Marshal(p)
	if err != nil {
		return nil
	}
	s := string(b)
	return &s
}

func poltronasDeTexto(s *string) []string {
	if s == nil {
		return nil
	}
	var p []string
	if err := json.Unmarshal([]byte(*s), &p); err != nil {
		return nil
	}
	return p
}

func paraLinha(t transacao.Transacao) transacaoRow {
	return transacaoRow{
		ID: t.ID, ReservaID: t.ReservaID, UsuarioID: t.UsuarioID, ValorTotal: t.ValorTotal,
		FormaPagamento:         nuloSeVazio(string(t.FormaPagamento)),
		Status:                 string(t.Status),
		CodigoTransacaoGateway: nuloSeVazio(t.CodigoTransacaoGateway),
		MotivoFalha:            nuloSeVazio(string(t.MotivoFalha)),
		CobrancaEmitida:        t.CobrancaEmitida, ResultadoAnunciado: t.ResultadoAnunciado,
		ExpiraEm: t.ExpiraEm, PagoEm: t.PagoEm, EstornadoEm: t.EstornadoEm, CriadoEm: t.CriadoEm, AtualizadoEm: t.AtualizadoEm,
		RequestID: nuloSeVazio(t.RequestID),
		SessaoID:  nuloSeVazio(t.SessaoID), Poltronas: poltronasParaTexto(t.Poltronas),
	}
}

func (r transacaoRow) paraDominio() transacao.Transacao {
	return transacao.Transacao{
		ID: r.ID, ReservaID: r.ReservaID, UsuarioID: r.UsuarioID, ValorTotal: r.ValorTotal,
		FormaPagamento:         transacao.FormaPagamento(vazioSeNulo(r.FormaPagamento)),
		Status:                 transacao.Status(r.Status),
		CodigoTransacaoGateway: vazioSeNulo(r.CodigoTransacaoGateway),
		MotivoFalha:            transacao.Motivo(vazioSeNulo(r.MotivoFalha)),
		CobrancaEmitida:        r.CobrancaEmitida, ResultadoAnunciado: r.ResultadoAnunciado,
		ExpiraEm: r.ExpiraEm, PagoEm: r.PagoEm, EstornadoEm: r.EstornadoEm, CriadoEm: r.CriadoEm, AtualizadoEm: r.AtualizadoEm,
		RequestID: vazioSeNulo(r.RequestID),
		SessaoID:  vazioSeNulo(r.SessaoID), Poltronas: poltronasDeTexto(r.Poltronas),
	}
}

type sessaoCanceladaRow struct {
	SessaoID    string    `gorm:"column:sessao_id;primaryKey"`
	CanceladaEm time.Time `gorm:"column:cancelada_em"`
}

func (sessaoCanceladaRow) TableName() string { return "sessoes_canceladas" }
