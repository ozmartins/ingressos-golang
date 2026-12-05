//go:build integration

package integration

import (
	"context"
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"testing"
	"time"

	"github.com/testcontainers/testcontainers-go"
	"github.com/testcontainers/testcontainers-go/modules/postgres"
	"github.com/testcontainers/testcontainers-go/wait"

	pgadapter "github.com/oseias/ingressos-golang/catalogo/internal/adapter/postgres"
)

var (
	banco    *pgadapter.Banco
	pool     *sql.DB
	urlBanco string
)

func TestMain(m *testing.M) {
	ctx := context.Background()

	container, err := postgres.Run(ctx, "postgres:16-alpine",
		postgres.WithDatabase("catalogo"),
		postgres.WithUsername("catalogo"),
		postgres.WithPassword("catalogo"),
		testcontainers.WithWaitStrategy(
			wait.ForLog("database system is ready to accept connections").
				WithOccurrence(2).WithStartupTimeout(60*time.Second)),
	)
	if err != nil {
		fmt.Fprintf(os.Stderr, "não foi possível subir o PostgreSQL de teste: %v\n", err)
		os.Exit(1)
	}
	defer func() { _ = testcontainers.TerminateContainer(container) }()

	url, err := container.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		fmt.Fprintf(os.Stderr, "string de conexão: %v\n", err)
		os.Exit(1)
	}

	urlBanco = url
	banco, err = pgadapter.Abrir(ctx, url)
	if err != nil {
		fmt.Fprintf(os.Stderr, "banco: %v\n", err)
		os.Exit(1)
	}
	defer banco.Fechar()
	pool = banco.SQL()

	if err := aplicarMigracoes(ctx); err != nil {
		fmt.Fprintf(os.Stderr, "migrações: %v\n", err)
		os.Exit(1)
	}

	os.Exit(m.Run())
}

func aplicarMigracoes(ctx context.Context) error {
	// Todas as migrações, em ordem (o prefixo numérico ordena): uma lista fixa
	// esquece as novas.
	arquivos, err := filepath.Glob("../../migrations/*.up.sql")
	if err != nil || len(arquivos) == 0 {
		return fmt.Errorf("listando migrações: %v (%d arquivos)", err, len(arquivos))
	}
	sort.Strings(arquivos)
	for _, arquivo := range arquivos {
		sql, err := os.ReadFile(arquivo)
		if err != nil {
			return fmt.Errorf("lendo %s: %w", arquivo, err)
		}
		if _, err := pool.ExecContext(ctx, string(sql)); err != nil {
			return fmt.Errorf("aplicando %s: %w", arquivo, err)
		}
	}
	return nil
}

func carregarFixtures(t *testing.T) {
	t.Helper()
	ctx := context.Background()
	if _, err := pool.ExecContext(ctx, `TRUNCATE outbox_eventos, sessoes, salas, cinemas, filmes CASCADE`); err != nil {
		t.Fatalf("limpando tabelas: %v", err)
	}
	sql, err := os.ReadFile("../fixtures/catalogo_exemplo.sql")
	if err != nil {
		t.Fatalf("lendo fixtures: %v", err)
	}
	if _, err := pool.ExecContext(ctx, string(sql)); err != nil {
		t.Fatalf("carregando fixtures: %v", err)
	}
}

func TestSchemaProprio(t *testing.T) {
	ctx := context.Background()

	var searchPath string
	if err := pool.QueryRowContext(ctx, `SELECT current_setting('search_path')`).Scan(&searchPath); err != nil {
		t.Fatalf("consultando search_path: %v", err)
	}
	if searchPath != "catalogo" {
		t.Errorf("search_path = %q, esperado \"catalogo\"", searchPath)
	}

	for _, tabela := range []string{"filmes", "cinemas", "salas", "sessoes"} {
		var emPublic *string
		if err := pool.QueryRowContext(ctx, `SELECT to_regclass('public.'|| $1)::text`, tabela).Scan(&emPublic); err != nil {
			t.Fatalf("consultando public.%s: %v", tabela, err)
		}
		if emPublic != nil {
			t.Errorf("tabela %q existe em public (%s); deveria existir só em catalogo", tabela, *emPublic)
		}
	}
}
