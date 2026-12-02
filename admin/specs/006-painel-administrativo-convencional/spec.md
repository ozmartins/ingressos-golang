# Feature Specification: Painel Administrativo Convencional

**Feature Branch**: `006-painel-administrativo-convencional` (sem branch própria: o trabalho é commitado direto na `master`)

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "me arrependi de usar o visual \"terminal\" pro painel administrativo. preciso que o modifiques de modo que ele tenha a aparência de um painel administrativo convencional."

## Contexto

Hoje o painel administrativo é um terminal retrô (monitor de fósforo): a pessoa digita comandos (`filmes listar`, `salas criar`, `login`...) e lê tabelas de texto. O pedido é **trocar essa interface** por um painel administrativo convencional: navegação lateral, telas de listagem em tabelas, formulários com campos, botões e mensagens de retorno. As **capacidades do catálogo continuam as mesmas** (consultar, criar, atualizar e remover filmes, cinemas, salas e sessões; ver o estado do serviço; autenticar-se); muda a forma de usá-las. O terminal deixa de ser a interface do painel.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Navegar e consultar o catálogo (Priority: P1)

Como administrador, quero abrir o painel e, por um menu lateral, escolher Filmes, Cinemas, Salas ou Sessões e ver os registros em uma tabela, para consultar o catálogo sem decorar comandos.

**Why this priority**: É a base do painel; sem listagem e navegação não há painel utilizável, e as consultas são públicas (valem mesmo sem login).

**Independent Test**: Abrir o painel, clicar em cada item do menu e conferir que a tabela correspondente aparece com os registros do catálogo; abrir o detalhe de um registro.

**Acceptance Scenarios**:

1. **Given** o painel aberto, **When** a pessoa vê a tela inicial, **Then** há um menu lateral com Filmes, Cinemas, Salas e Sessões, um cabeçalho com o nome do painel e o estado de autenticação, e nenhum elemento com aparência de terminal (fundo preto/fósforo, fonte monoespaçada de console, prompt de comando).
2. **Given** o menu, **When** a pessoa escolhe um item, **Then** vê uma tabela com os registros daquele recurso, com cabeçalhos legíveis em português e valores formatados (datas, preços, situação) em vez de texto cru.
3. **Given** uma tabela, **When** a pessoa escolhe um registro, **Then** vê seus detalhes completos.
4. **Given** uma listagem sem registros, **When** exibida, **Then** aparece uma mensagem de "nenhum registro" com a ação de criar (se autenticada).
5. **Given** uma listagem em carregamento, **When** a resposta ainda não chegou, **Then** há indicação visível de carregamento; se a consulta falhar, uma mensagem de erro com opção de tentar de novo.
6. **Given** uma tela estreita (tablet/celular), **When** o painel é aberto, **Then** o menu se recolhe e as tabelas largas rolam na horizontal sem quebrar o layout.

---

### User Story 2 - Autenticar-se (Priority: P1)

Como administrador, quero entrar e sair pelo painel com botões, para poder executar as operações de escrita.

**Why this priority**: Criar, atualizar e remover exigem autenticação; é pré-requisito da US3.

**Independent Test**: Clicar em "Entrar", concluir o login na página do provedor de identidade e voltar ao painel autenticado; clicar em "Sair" e ver o painel deslogado.

**Acceptance Scenarios**:

1. **Given** o painel sem sessão, **When** a pessoa clica em "Entrar", **Then** é levada à página de login do provedor de identidade e, ao concluir, volta ao painel mostrando que está autenticada (nome do usuário ou indicação equivalente).
2. **Given** a pessoa autenticada, **When** clica em "Sair", **Then** a sessão é encerrada e as ações de escrita deixam de ficar disponíveis.
3. **Given** a pessoa sem sessão, **When** tenta acessar uma ação de escrita, **Then** vê convite claro para entrar, sem perder a tela em que estava.
4. **Given** a sessão expirada ou recusada pela API, **When** uma operação falha por autenticação, **Then** a mensagem explica que é preciso entrar novamente.

---

### User Story 3 - Criar, editar e remover registros (Priority: P2)

Como administrador autenticado, quero preencher formulários e usar botões de editar e remover, para manter o catálogo atualizado sem digitar comandos.

**Why this priority**: É o uso administrativo central, mas depende de navegação (US1) e login (US2).

**Independent Test**: Autenticada, criar um filme por um formulário, editá-lo, e removê-lo confirmando; conferir a tabela refletindo cada passo.

**Acceptance Scenarios**:

1. **Given** uma listagem e a pessoa autenticada, **When** clica em "Novo", **Then** abre um formulário com todos os campos do recurso (rótulo em português, obrigatoriedade indicada, tipo de entrada adequado: número, data/hora, lista de opções, caixa de marcação) e valores padrão quando existirem.
2. **Given** um formulário, **When** a pessoa envia com valores inválidos ou campos obrigatórios vazios, **Then** cada campo com problema mostra sua mensagem e nada é enviado.
3. **Given** um formulário válido, **When** é enviado, **Then** o registro é salvo, a pessoa volta à listagem com aviso de sucesso e o novo registro aparece.
4. **Given** um registro, **When** a pessoa clica em "Editar", **Then** o formulário vem preenchido com os valores atuais e a gravação atualiza o registro.
5. **Given** um registro, **When** a pessoa clica em "Remover", **Then** é pedida confirmação explícita antes da remoção; confirmada, o registro some da tabela; cancelada, nada muda.
6. **Given** uma sala, **When** a pessoa a cria ou edita, **Then** consegue informar a configuração de fileiras (letra, assentos, tipo) adicionando e removendo fileiras na própria tela.
7. **Given** a API recusar a operação (regra de negócio, conflito, indisponibilidade), **When** isso ocorre, **Then** a mensagem da API é mostrada de forma compreensível sem perder o que foi digitado.
8. **Given** a pessoa sem sessão, **When** vê uma listagem, **Then** os botões de escrita ficam ocultos ou desabilitados com a indicação de que exigem login.

---

### User Story 4 - Ver o estado do serviço (Priority: P3)

Como administrador, quero ver numa tela inicial (ou item de menu) se o serviço de catálogo está saudável, para saber se um erro vem do serviço.

**Why this priority**: Conforto operacional; substitui o comando `health`.

**Independent Test**: Abrir a tela de estado e conferir indicador de saudável/indisponível coerente com o serviço.

**Acceptance Scenarios**:

1. **Given** o painel aberto, **When** a pessoa acessa o estado do serviço, **Then** vê um indicador visual (ok/indisponível) com a informação devolvida pelo serviço e a hora da consulta.
2. **Given** o serviço fora do ar, **When** consultado, **Then** o indicador mostra indisponível sem travar o restante do painel.

---

### Edge Cases

- Recarregar a página com o painel autenticado: a sessão não é persistida entre recarregamentos (comportamento atual de manter o token só em memória); a pessoa vê o estado deslogado e pode entrar de novo.
- Voltar do login com falha ou cancelamento: o painel mostra mensagem e permanece deslogado.
- Remover um registro que tem dependentes (ex.: cinema com salas, sala com sessões): a mensagem da API é exibida e o registro permanece.
- Duplo clique em "Salvar"/"Remover": apenas uma operação é enviada.
- Listas grandes: a tabela continua utilizável (rolagem; paginação ou limite visível se a API devolver muitos registros).
- Endereço direto (link) de uma tela: abrir a URL leva à tela correspondente e o botão voltar do navegador funciona como esperado.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: O painel MUST apresentar aparência de painel administrativo convencional: menu lateral de navegação, cabeçalho, área de conteúdo, tabelas, formulários, botões, avisos e diálogos de confirmação, em fonte e paleta comuns de interface (sem estética de terminal, monitor de fósforo ou console).
- **FR-002**: O painel MUST dispensar a digitação de comandos: todas as operações antes disponíveis por comando passam a ser feitas por navegação, botões e formulários.
- **FR-003**: O painel MUST oferecer, para Filmes, Cinemas, Salas e Sessões, as operações de listar, ver detalhe, criar, atualizar e remover, equivalentes às do terminal atual e sobre a mesma API do catálogo.
- **FR-004**: As listagens MUST exibir tabelas com colunas legíveis em português e valores formatados, indicação de carregamento, estado vazio e estado de erro com nova tentativa.
- **FR-005**: Os formulários MUST apresentar todos os campos que o terminal pedia hoje, com os mesmos requisitos de obrigatoriedade, limites e valores padrão, validar antes do envio e indicar o erro junto de cada campo.
- **FR-006**: A remoção MUST exigir confirmação explícita.
- **FR-007**: O painel MUST permitir entrar e sair pelo provedor de identidade já usado (login pela página do Keycloak), mantendo o token apenas em memória, e MUST exibir o estado de autenticação no cabeçalho.
- **FR-008**: As operações de escrita MUST ficar indisponíveis sem sessão, com orientação clara para entrar; consultas públicas MUST continuar funcionando sem login.
- **FR-009**: O painel MUST mostrar o estado do serviço de catálogo (equivalente ao comando `health`).
- **FR-010**: O painel MUST exibir mensagens de sucesso e de erro (incluindo as devolvidas pela API) após cada operação, sem expor JSON cru ao usuário.
- **FR-011**: O painel MUST ser utilizável em telas desde 360 px de largura até desktop, recolhendo o menu em telas estreitas.
- **FR-012**: O painel MUST ser operável por teclado e ter contraste e rótulos adequados para leitores de tela (formulários com rótulos associados, foco visível, diálogos com foco controlado).
- **FR-013**: O painel MUST permitir links diretos para cada tela e funcionar com o botão voltar do navegador.
- **FR-014**: O terminal (tela, comandos, ajuda, histórico) MUST ser removido da interface do painel; a lógica reaproveitável de acesso à API e autenticação é mantida.
- **FR-015**: A troca de interface MUST NOT alterar a API do catálogo, o realm do Keycloak, nem o empacotamento/implantação do painel.

### Key Entities *(include if feature involves data)*

- **Filme**: obra exibida; título, duração, classificação e demais atributos já existentes no catálogo.
- **Cinema**: unidade exibidora; dados cadastrais e de localização já existentes.
- **Sala**: pertence a um cinema; possui configuração de fileiras (letra, quantidade de assentos, tipo NORMAL/PCD/NAMORADEIRA).
- **Sessão**: exibição de um filme numa sala em data/hora, com preço e situação.
- **Sessão do usuário**: estado de autenticação da pessoa no painel (autenticada ou não, identificação exibível), mantido só em memória.
- **Estado do serviço**: situação (saudável/indisponível) do serviço de catálogo no momento da consulta.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Uma pessoa que nunca usou o painel consegue, sem instruções, listar os filmes em até 10 segundos após abrir a página.
- **SC-002**: Uma pessoa autenticada cadastra um novo filme em até 1 minuto, sem digitar nenhum comando.
- **SC-003**: 100% das operações disponíveis no terminal atual (listar, obter, criar, atualizar, remover nos quatro recursos, estado do serviço, entrar e sair) são realizáveis no novo painel.
- **SC-004**: Em uma revisão visual de todas as telas, nenhuma exibe elemento de terminal (fundo de console, prompt, saída em texto monoespaçado como interface principal).
- **SC-005**: Todos os campos inválidos num formulário são sinalizados de uma só vez, antes do envio, em 100% dos casos de validação cobertos.
- **SC-006**: O painel permanece utilizável (sem rolagem horizontal da página, exceto dentro de tabelas largas) em larguras de 360 px, 768 px e 1280 px.
- **SC-007**: Toda ação destrutiva exige confirmação: 0 remoções ocorrem com um único clique.

## Assumptions

- "Painel administrativo convencional" significa o padrão amplamente conhecido: barra lateral + cabeçalho + conteúdo com tabelas e formulários, tema claro por padrão; não há exigência de identidade visual específica nem de tema escuro (pode ser considerado depois).
- O escopo funcional é o do terminal atual (catálogo: filmes, cinemas, salas, sessões, estado do serviço, login/logout); novas funcionalidades (dashboards, relatórios, gestão de usuários, outros serviços como estoque ou pagamento) estão fora de escopo.
- O terminal não será mantido como modo alternativo; o pedido é de substituição.
- O login por client credentials digitado no terminal (`login <client_id> <client_secret>`) deixa de existir no painel; fica apenas o login pela página do provedor de identidade, adequado a pessoas.
- O painel continua sendo uma aplicação de página única, com sessão só em memória (recarregar exige novo login), como hoje.
- A API do catálogo, as regras de autorização (papel de administrador do catálogo) e o proxy/implantação existentes são reutilizados sem mudança.
- O idioma da interface é o português do Brasil.
- Trabalho commitado direto na `master`, sem branch de feature (convenção do repositório).
