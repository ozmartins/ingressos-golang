# Feature Specification: Tela de Portaria no painel administrativo

**Feature Branch**: `007-portaria` (sem branch própria: o trabalho é commitado direto na `master`)

**Created**: 2026-12-03

**Status**: Implemented (especificação registrada junto com a implementação)

**Input**: User description: "tela de portaria (POST /ingressos/validar)"; opção escolhida: "Tela no admin + usuário porteiro"

## Contexto

A notificação já valida ingressos em `POST /api/v1/ingressos/validar`, exigindo o papel `portaria-validar`; até aqui só o client técnico `portaria-svc` (client credentials) o tinha, e não havia interface para usar. Esta feature acrescenta a tela "Portaria" ao painel e um usuário de realm `portaria` com esse papel, que entra pelo login normal do painel. O back-end não muda: o papel continua sendo a regra.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Validar a entrada de um ingresso (Priority: P1)

O porteiro entra no painel com o usuário `portaria`, abre "Portaria", cola ou lê o código do ingresso e aciona "Validar". A tela mostra em destaque "Entrada autorizada" (verde), "Ingresso já utilizado" ou "Ingresso inválido" (vermelho). O campo é limpo e volta a ter foco para o próximo ingresso.

**Why this priority**: É o uso do ingresso; sem ele o código emitido não tem efeito.

**Independent Test**: Validar um ingresso válido (autorizado), validá-lo de novo (já utilizado) e validar um código falso (inválido).

**Acceptance Scenarios**:

1. **Given** um ingresso válido, **When** o código é validado, **Then** aparece "Entrada autorizada" e o ingresso passa a utilizado.
2. **Given** um ingresso já utilizado, **When** o código é validado, **Then** aparece "Ingresso já utilizado" com a mensagem do serviço.
3. **Given** um código malformado, adulterado ou inexistente, **When** é validado, **Then** aparece "Ingresso inválido".
4. **Given** uma validação concluída, **When** o resultado aparece, **Then** o campo fica vazio e com foco, e a validação entra em "Validações recentes" (as 8 últimas desta aba).

### User Story 2 - Entender por que não foi possível validar (Priority: P2)

Quando o problema não é o ingresso, a tela explica a causa em amarelo e não perde o código digitado.

**Acceptance Scenarios**:

1. **Given** um usuário sem o papel `portaria-validar` (ex.: `ufsc`), **When** valida, **Then** a tela diz que falta o papel e sugere entrar com o usuário da portaria.
2. **Given** um token expirado (401), **When** valida, **Then** a sessão é encerrada, a tela oferece "Entrar" e o código permanece no campo.
3. **Given** muitas validações seguidas (429), **When** valida, **Then** a tela pede para aguardar os segundos do `Retry-After`.
4. **Given** o serviço fora do ar ou sem resposta, **When** valida, **Then** a tela avisa que o ingresso **não** foi validado e mantém o código.

### Edge Cases

- Sem sessão, a rota `/portaria` pede login e volta para ela depois.
- Espaços em volta do código são removidos antes do envio; campo vazio não envia.
- Duplo clique não envia duas vezes (botão desabilitado durante a validação).
- O histórico é só da aba (memória), não persiste.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: O painel MUST ter o item de menu "Portaria" e a rota `/portaria`, protegida por sessão.
- **FR-002**: A tela MUST enviar `{"codigo_qr": "<código>"}` para `POST /notificacao/api/v1/ingressos/validar` com o token da sessão.
- **FR-003**: A tela MUST distinguir 200, 409, 404, 401, 403, 429 (com `Retry-After`), outras respostas e falha de rede/tempo, conforme as histórias.
- **FR-004**: O realm MUST ter o usuário `portaria` com o papel `portaria-validar`, senha vinda de `PORTARIA_USER_PASSWORD` no `.env`.
- **FR-005**: O painel MUST alcançar a notificação pelo proxy de mesma origem (`/notificacao` no Vite e no nginx).
- **FR-006**: O back-end MUST NOT mudar: a autorização continua sendo o papel no token.

## Success Criteria *(mandatory)*

- **SC-001**: Validar um ingresso leva 1 ação após colar o código, com resultado visível em menos de 1 s no compose.
- **SC-002**: 100% dos desfechos do contrato têm mensagem própria coberta por teste.
- **SC-003**: Um usuário sem o papel nunca consegue dar baixa em ingresso (403 do serviço).

## Assumptions

- O login do porteiro usa o mesmo client público `cinema-app` (PKCE), sem segredo no navegador.
- Leitura de QR por câmera fica fora do escopo: leitores de código funcionam como teclado e "digitam" o código no campo.
