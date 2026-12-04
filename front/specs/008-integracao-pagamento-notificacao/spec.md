# Feature Specification: Pagamento real e emissão do ingresso no checkout

**Feature Branch**: `008-integracao-pagamento-notificacao` (sem branch própria: o trabalho é commitado direto na `master`)

**Created**: 2026-12-03

**Status**: Implemented (especificação registrada depois da implementação; commit 84ae60d, PIX acrescentado em seguida)

**Input**: User description: "integre o front com pagamento e notificacao" e, depois, "oferecer PIX no front"

## Contexto

Até a feature 004 o checkout simulava a cobrança no próprio navegador e o PDF da 006 trazia um código derivado localmente. O back-end já tinha o fluxo assíncrono completo: `estoque` publica `reserva.criada`, `pagamento` abre a transação e cobra, `notificacao` emite o ingresso assinado ao consumir `pagamento.sucesso`. Esta feature liga a página de pagamento a esse fluxo real.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Pagar com cartão e receber o ingresso emitido (Priority: P1)

Depois de reservar os assentos, a pessoa informa o cartão e confirma. A página acompanha a cobrança no serviço de pagamento e, quando aprovada, espera o ingresso emitido pelo serviço de notificação; a confirmação mostra o código do ingresso e libera o PDF com esse código.

**Why this priority**: É o fluxo de compra; sem ele o site não vende de verdade.

**Independent Test**: Reservar, pagar com um cartão aprovado pelo adquirente simulado e conferir o código do ingresso na confirmação e em "Meus ingressos".

**Acceptance Scenarios**:

1. **Given** uma reserva recém-criada, **When** a pessoa confirma o pagamento antes de o serviço de pagamento ter aberto a transação, **Then** a página tenta de novo até a transação existir, sem mostrar erro.
2. **Given** um cartão aprovado, **When** o pagamento termina, **Then** a página espera o ingresso e mostra a confirmação com o código emitido pela notificação.
3. **Given** um cartão recusado (centavos `.13`) ou sem saldo (`.66`), **When** o pagamento termina, **Then** a página informa a recusa e permite tentar de novo dentro do prazo da reserva.
4. **Given** uma reserva expirada, **When** a pessoa tenta pagar, **Then** a página informa que o prazo acabou e oferece escolher os assentos de novo.
5. **Given** uma cobrança que não chega a um desfecho (`PENDENTE_VERIFICACAO`, centavos `.99`), **When** as tentativas acabam, **Then** a página avisa que o pagamento está em verificação e aponta "Meus ingressos".
6. **Given** um token expirado, **When** qualquer chamada responde 401, **Then** a sessão é descartada e a pessoa volta ao login, retornando à mesma página.

### User Story 2 - Pagar com PIX (Priority: P2)

Na página de pagamento a pessoa escolhe entre "Cartão de crédito" e "PIX". Com PIX não há formulário de cartão: um aviso explica que a cobrança é simulada e um botão "Pagar com PIX" segue o mesmo acompanhamento do cartão.

**Why this priority**: O serviço de pagamento já aceita PIX; oferecê-lo completa o contrato, mas o cartão já entrega a compra.

**Independent Test**: Escolher PIX, pagar e ver a transação registrada com `forma_pagamento = PIX` e o ingresso emitido.

**Acceptance Scenarios**:

1. **Given** a página de pagamento, **When** ela abre, **Then** "Cartão de crédito" vem selecionado e o formulário de cartão aparece.
2. **Given** PIX selecionado, **When** a pessoa aciona "Pagar com PIX", **Then** a escolha enviada ao serviço é `PIX` e nenhum dado de cartão é pedido.
3. **Given** um pagamento em andamento, **When** ele está sendo processado, **Then** a escolha de forma fica desabilitada.

### Edge Cases

- A forma já foi escolhida antes (409 `forma-pagamento-ja-escolhida`, ex.: aba recarregada): a página só acompanha o estado, sem erro.
- 429/503 do serviço de pagamento são passageiros: a página tenta de novo na próxima volta.
- O ingresso não aparece dentro do tempo de espera: a confirmação diz que o pagamento foi aprovado e que o ingresso estará em "Meus ingressos".
- Sair da página aborta as chamadas pendentes.
- Nenhum dado de cartão é enviado ao back-end (o adquirente é simulado); só a forma de pagamento.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: A página de pagamento MUST registrar a forma escolhida no serviço de pagamento (`POST /api/v1/pagamentos/reserva/{reserva_id}`) com o token da pessoa.
- **FR-002**: A página MUST repetir a escolha enquanto a transação não existir (404) e acompanhar o estado (`GET` do mesmo recurso) até `PAGO`, `RECUSADO`, `CANCELADO` ou o fim das tentativas.
- **FR-003**: Com `PAGO`, a página MUST esperar o ingresso da reserva em `GET /api/v1/ingressos/meus-ingressos` e usar o `codigo_qr` dele na confirmação e no PDF.
- **FR-004**: A página MUST tratar 409 `reserva-expirada` como expiração e 409 `forma-pagamento-ja-escolhida` como "só acompanhar".
- **FR-005**: Respostas 401 MUST encerrar a sessão e levar ao login com retorno à página atual.
- **FR-006**: A página MUST oferecer as formas `CARTAO_CREDITO` (padrão) e `PIX`; com PIX MUST NOT exibir nem validar o formulário de cartão.
- **FR-007**: O front MUST acessar `pagamento` e `notificacao` pelo mesmo proxy de origem (Vite em dev, nginx no compose).

## Success Criteria *(mandatory)*

- **SC-001**: Uma compra aprovada termina com o código emitido pela notificação na tela em menos de 10 s no ambiente do compose.
- **SC-002**: 100% das respostas do contrato (200, 202, 404, 409, 401, 429, 503) têm tratamento coberto por teste.
- **SC-003**: Uma compra com PIX gera transação `PIX` e ingresso `VALIDO`, sem nenhum campo de cartão preenchido.

## Assumptions

- O adquirente do serviço de pagamento é simulado e decide pelos centavos do valor; o front não envia dados de cartão.
- O código do pedido continua sendo um identificador de exibição; o que vale na portaria é o código assinado da notificação.
