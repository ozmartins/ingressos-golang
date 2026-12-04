# Implementation Plan: Página "Meus ingressos" com detalhes e PDF

**Branch**: `009-meus-ingressos` (sem branch própria; direto na `master`) | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Summary

Back-end enriquecido: o fato `pagamento.sucesso` passa a carregar `sessao_id` e `poltronas_ids` (guardados na transação desde `reserva.criada`) e a notificação persiste esses campos e o `valor_total` no ingresso. O front lista os ingressos, resolve os detalhes no catálogo com cache por id (`detalharIngressos`) e monta o PDF com `montarIngressos` a partir de `dadosPdf(item)`, que usa o valor pago.

## Technical Context

**Language/Version**: Go (pagamento, notificacao); TypeScript/React 19 (front)
**Primary Dependencies**: nenhuma nova
**Storage**: PostgreSQL — `pagamento.transacoes` (+`sessao_id`, `poltronas`, migração 000004); `notificacao.ingressos_emitidos` (+`sessao_id`, `poltronas`, migração 000002; +`valor_total DECIMAL(10,2)`, migração 000003)
**Testing**: `go test` (unidade e integração com Testcontainers), Vitest + Testing Library
**Constraints**: campos novos opcionais no evento (`omitempty`) e anuláveis no banco, para compatibilidade com mensagens e linhas antigas; `valor_total` decodificado como `json.Number` e validado (> 0) antes de gravar

## Constitution Check

Sem constituição preenchida: sem gates. Arquitetura hexagonal respeitada (núcleo sem adaptadores). **Sem violações.**

## Project Structure

```text
pagamento/
├── internal/domain/transacao, usecase (Intencao, FatoPagamentoSucesso)
├── internal/adapter/postgres/modelos.go
└── migrations/000004_sessao_e_poltronas.*.sql
notificacao/
├── internal/domain/ingresso/ingresso.go          # SessaoID, Poltronas, ValorTotal
├── internal/usecase/emitir_ingresso.go           # Anuncio decodifica e valida os campos
├── internal/adapter/postgres/modelos.go
├── internal/adapter/http/handlers.go, openapi/openapi.yaml
└── migrations/000002_sessao_e_poltronas.*, 000003_valor_total.*
front/src/
├── api/catalogo.ts (buscarSessao, buscarSala), api/notificacao.ts, api/tipos.ts
├── dominio/meusIngressos.ts      # detalhar, ordenar, filtrar, dadosPdf
├── dominio/ingressoPdf.ts        # DadosPdf, codigoPedido derivado da reserva
├── componentes/PaginaMeusIngressos.tsx
└── dominio/rotas.ts              # /meus-ingressos
```

## Complexity Tracking

Sem desvios.
