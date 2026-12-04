# Implementation Plan: Pagamento real e emissão do ingresso no checkout

**Branch**: `008-integracao-pagamento-notificacao` (sem branch própria; direto na `master`) | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Summary

Dois clientes HTTP novos (`src/api/pagamento.ts`, `src/api/notificacao.ts`) sobre o `http.ts` existente, injetados em `PaginaPagamento` como `ServicosPagamento` para os testes. `pagarReserva` faz um laço único "escolher forma → consultar" com espera entre voltas (abortável), porque a transação nasce do evento `reserva.criada` e pode ainda não existir. `aguardarIngresso` consulta `meus-ingressos` até achar a reserva. O PIX é um `fieldset` de rádios na própria página: a forma escolhida vai no `pagar(reservaId, forma, token, sinal)`.

## Technical Context

**Language/Version**: TypeScript, React 19 (existentes)
**Primary Dependencies**: nenhuma nova
**Storage**: nenhum (sessão OIDC já em `sessionStorage`)
**Testing**: Vitest + Testing Library; clientes testados com `fetch` falso, página com serviços injetados
**Target Platform**: navegadores modernos
**Project Type**: SPA (só `front/`; back-end já existia)
**Constraints**: sem CORS nos serviços → proxies `/pagamento` (8083) e `/notificacao` (8084) no `vite.config.ts` e no `nginx.conf`; espera abortável ao sair da página

## Constitution Check

`.specify/memory/constitution.md` segue como modelo não preenchido: sem gates. **Sem violações.**

## Project Structure

```text
front/src/
├── api/http.ts             # NaoAutenticado, esperar(ms, sinal)
├── api/pagamento.ts        # NOVO: consultarPagamento, escolherForma, pagarReserva, ReservaExpirada, ErroPagamento
├── api/notificacao.ts      # NOVO: listarMeusIngressos, aguardarIngresso, ErroNotificacao
├── api/tipos.ts            # Pagamento, Ingresso, FormaPagamento
├── componentes/PaginaPagamento.tsx  # acompanhamento real + escolha Cartão/PIX
├── dominio/ingressoPdf.ts  # codigoIngresso no PDF
├── infra/gerarPdf.ts       # imprime o código do ingresso
├── index.css               # .escolha-forma
vite.config.ts, nginx.conf  # proxies /pagamento e /notificacao
```

## Complexity Tracking

Sem desvios.
