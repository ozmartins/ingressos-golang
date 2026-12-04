# Feature Specification: Página "Meus ingressos" com detalhes e PDF

**Feature Branch**: `009-meus-ingressos` (sem branch própria: o trabalho é commitado direto na `master`)

**Created**: 2026-12-03

**Status**: Implemented (especificação registrada depois da implementação; commit dec5708, PDF acrescentado em seguida)

**Input**: User description: "crie a página meus ingressos" (opção escolhida: back-end enriquecido) e, depois, "PDF em Meus ingressos"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ver meus ingressos com filme, sessão e assentos (Priority: P1)

A pessoa logada abre "Meus ingressos" pela barra de conta e vê seus ingressos em cartões com pôster, filme, classificação, cinema, sala, dia/horário, assentos, situação (Válido, Utilizado, Cancelado) e, nos válidos, o código para a portaria.

**Why this priority**: Depois da compra é o único lugar onde a pessoa reencontra o ingresso.

**Independent Test**: Comprar um ingresso e abri-lo em "Meus ingressos" com todos os detalhes.

**Acceptance Scenarios**:

1. **Given** ingressos de sessões futuras e passadas, **When** a página abre, **Then** os válidos de sessões futuras vêm primeiro, em ordem de horário, e os demais depois, do mais recente ao mais antigo.
2. **Given** a página, **When** a pessoa usa o filtro (Todos, Válidos, Utilizados, Cancelados), **Then** só os ingressos daquela situação aparecem.
3. **Given** um ingresso cuja sessão não existe mais no catálogo, **When** a página abre, **Then** o cartão mostra "Detalhes da sessão indisponíveis" sem quebrar a lista.
4. **Given** nenhuma sessão de login, **When** a pessoa abre a página, **Then** vai ao login e volta à página depois.
5. **Given** nenhum ingresso, **When** a página abre, **Then** aparece um convite para ver os filmes em cartaz.

### User Story 2 - Baixar o ingresso em PDF (Priority: P2)

Nos ingressos válidos, um botão "Baixar ingresso (PDF)" gera o mesmo documento da confirmação de compra: um ingresso por assento, o código assinado para a portaria e o resumo com o valor efetivamente pago.

**Why this priority**: Recupera o PDF fora do momento da compra (outro aparelho, arquivo perdido).

**Independent Test**: Baixar o PDF de um ingresso válido e conferir assentos, código e total pago.

**Acceptance Scenarios**:

1. **Given** um ingresso válido com sessão, assentos e valor pago conhecidos, **When** a pessoa aciona o botão, **Then** o PDF é baixado com o código do ingresso e o total igual ao valor pago.
2. **Given** um ingresso emitido antes de o valor pago ser guardado, ou utilizado/cancelado, **When** a página abre, **Then** o botão não aparece.
3. **Given** uma falha ao gerar o PDF, **When** ela ocorre, **Then** o cartão avisa e permite tentar de novo.

### Edge Cases

- O preço atual da sessão pode ter mudado: o PDF usa o valor pago, nunca o preço corrente.
- Ingressos antigos sem sessão/assentos/valor continuam listados, com os campos ausentes.
- Token recusado (401) durante o carregamento: sessão descartada e retorno ao login.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: A notificação MUST guardar, por ingresso, a sessão, os rótulos das poltronas e o valor pago vindos de `pagamento.sucesso`, e devolvê-los em `GET /api/v1/ingressos/meus-ingressos` (`sessao_id`, `poltronas`, `valor_total`, nulos/vazios quando ausentes).
- **FR-002**: O pagamento MUST propagar `sessao_id` e `poltronas_ids` de `reserva.criada` para `pagamento.sucesso` (o `valor_total` já era publicado).
- **FR-003**: A página MUST resolver filme, sala e cinema no catálogo, consultando cada sessão/filme/sala/cinema uma única vez.
- **FR-004**: A página MUST ordenar, filtrar e exibir a situação de cada ingresso conforme a US1.
- **FR-005**: A página MUST oferecer o PDF só para ingressos válidos com sessão, assentos e valor pago conhecidos, usando o código assinado e o valor pago.
- **FR-006**: Valores monetários MUST ser preservados com centavos exatos do banco ao PDF (decimal em texto/`json.Number` no back-end, centavos inteiros no front).

## Success Criteria *(mandatory)*

- **SC-001**: Um ingresso recém-comprado aparece com todos os detalhes em até 2 s após a emissão.
- **SC-002**: O total do PDF é igual, ao centavo, ao `valor_total` da transação.
- **SC-003**: Ingressos sem detalhes (anteriores à feature) continuam listados sem erro.

## Assumptions

- O código do pedido no PDF é derivado da reserva (`ING-` + 8 primeiros caracteres do id), estável entre a confirmação e "Meus ingressos".
- Não há taxa de conveniência separada: o total pago é a soma dos assentos.
