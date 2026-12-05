package postgres

import (
	"encoding/json"
	"time"

	"github.com/oseias/ingressos-golang/notificacao/internal/domain/aviso"
	"github.com/oseias/ingressos-golang/notificacao/internal/domain/ingresso"
)

type ingressoRow struct {
	ID          string     `gorm:"column:id;primaryKey"`
	ReservaID   string     `gorm:"column:reserva_id"`
	UsuarioID   string     `gorm:"column:usuario_id"`
	CodigoQR    string     `gorm:"column:codigo_qr"`
	Status      string     `gorm:"column:status"`
	UtilizadoEm *time.Time `gorm:"column:utilizado_em"`
	CriadoEm    time.Time  `gorm:"column:criado_em"`
	SessaoID    *string    `gorm:"column:sessao_id"`
	// Poltronas guarda a lista como texto JSON (`["A1","A2"]`): só é lida de volta inteira.
	Poltronas *string `gorm:"column:poltronas"`
	// ValorTotal é DECIMAL(10,2) no banco, lido e gravado como texto (sem ponto flutuante).
	ValorTotal *string `gorm:"column:valor_total"`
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

func (ingressoRow) TableName() string { return "ingressos_emitidos" }

func paraLinha(i ingresso.Ingresso) ingressoRow {
	return ingressoRow{
		ID: i.ID, ReservaID: i.ReservaID, UsuarioID: i.UsuarioID, CodigoQR: i.CodigoQR,
		Status: string(i.Status), UtilizadoEm: i.UtilizadoEm, CriadoEm: i.CriadoEm,
		SessaoID: nuloSeVazio(i.SessaoID), Poltronas: poltronasParaTexto(i.Poltronas),
		ValorTotal: nuloSeVazio(i.ValorTotal),
	}
}

func (r ingressoRow) paraDominio() ingresso.Ingresso {
	return ingresso.Ingresso{
		ID: r.ID, ReservaID: r.ReservaID, UsuarioID: r.UsuarioID, CodigoQR: r.CodigoQR,
		Status: ingresso.Status(r.Status), UtilizadoEm: r.UtilizadoEm, CriadoEm: r.CriadoEm,
		SessaoID: vazioSeNulo(r.SessaoID), Poltronas: poltronasDeTexto(r.Poltronas),
		ValorTotal: vazioSeNulo(r.ValorTotal),
	}
}

type avisoRow struct {
	ID         string    `gorm:"column:id;primaryKey"`
	IngressoID string    `gorm:"column:ingresso_id"`
	UsuarioID  string    `gorm:"column:usuario_id"`
	Tipo       string    `gorm:"column:tipo"`
	Canal      string    `gorm:"column:canal"`
	Status     string    `gorm:"column:status"`
	Detalhes   *string   `gorm:"column:detalhes"`
	EnviadoEm  time.Time `gorm:"column:enviado_em"`
}

func (avisoRow) TableName() string { return "registros_notificacao" }

func avisoParaLinha(r aviso.Registro) avisoRow {
	var detalhes *string
	if r.Detalhes != "" {
		detalhes = &r.Detalhes
	}
	return avisoRow{
		ID: r.ID, IngressoID: r.IngressoID, UsuarioID: r.UsuarioID, Tipo: tipoOuEmissao(r.Tipo),
		Canal: string(r.Canal), Status: string(r.Desfecho), Detalhes: detalhes, EnviadoEm: r.EnviadoEm,
	}
}

func tipoOuEmissao(t aviso.Tipo) string {
	if t == "" {
		return string(aviso.Emissao)
	}
	return string(t)
}
