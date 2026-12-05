# Front: página inicial de Ingressos

Aplicação React + TypeScript + Vite voltada ao público. A página inicial tem duas abas, **Filmes** e **Cinemas**, cada uma com filtros para localizar rapidamente o item procurado.

- **Filmes:** busca por título e filtros de gênero, classificação etária e situação (em cartaz, em breve).
- **Cinemas:** busca por nome e filtros de estado e cidade (as cidades dependem do estado escolhido).
- A aba ativa fica na URL (`/?aba=filmes` ou `/?aba=cinemas`) e os filtros de cada aba são mantidos ao alternar entre elas.

- **Cinemas do filme (`/filmes/{id}`):** clicar no card de um filme abre a página com os dados do filme e os cinemas ativos que o têm em cartaz (ao menos uma sessão futura), com filtro por UF e cidade. Cada cinema tem o botão "Comprar Ingressos", com o mesmo comportamento do botão da página do cinema (login se necessário e abertura da compra do filme naquele cinema). Usa `GET /api/v1/filmes/{id}` e `/sessoes?filme_id=`. "Voltar" retorna à aba de filmes com os filtros preservados. Detalhes em `specs/005-cinemas-do-filme/`.
- **Detalhe do cinema (`/cinemas/{id}`):** clicar no card de um cinema abre a página com os dados do cinema, suas salas ativas e a programação (sessões agrupadas por filme, com filtro por dia). Só aparecem filmes **em cartaz**. "Voltar" retorna à aba de cinemas com os filtros preservados. Em hospedagem estática, `/cinemas/*` deve cair no `index.html` (o Vite dev/preview já faz isso).

Especificação, plano e tarefas: [`specs/001-home-filmes-cinemas/`](specs/001-home-filmes-cinemas/) e [`specs/002-detalhe-cinema/`](specs/002-detalhe-cinema/).

## Como rodar

Pré-requisito: o serviço `catalogo` no ar na porta 8082 (`cd .. && docker compose up --build catalogo`).

```
npm install
npm run dev       # http://localhost:5173
npm test          # testes (Vitest)
npm run lint
npm run build
```

## Acesso ao catálogo

O catálogo não envia cabeçalhos CORS. Em desenvolvimento (`npm run dev`) e no `npm run preview`, o Vite encaminha `/catalogo/*` para `http://localhost:8082/*` (ver `vite.config.ts`). Para apontar para outra base, defina `VITE_CATALOGO_URL` (padrão: `/catalogo`).

O `estoque` (mapa de assentos e reservas) também não envia CORS: `/estoque/*` é encaminhado para `http://localhost:8085/*`; base configurável por `VITE_ESTOQUE_URL` (padrão: `/estoque`).

### Página de compra

O botão "Comprar Ingressos" abre `/cinemas/{cinemaId}/filmes/{filmeId}/comprar?sessao={id}`. A rota exige login: sem sessão, o usuário vai ao Keycloak e volta à mesma página. Selecionar assentos e "Continuar" cria a reserva temporária no `estoque` (requer o serviço no ar na porta 8085). Detalhes em `specs/003-selecao-assentos/`.

Depois de reservar, a página de pagamento fala com o `pagamento` e o `ingresso`, também por proxy (`/pagamento/*` → `http://localhost:8083/*`, `/ingresso/*` → `http://localhost:8084/*`; bases configuráveis por `VITE_PAGAMENTO_URL` e `VITE_INGRESSO_URL`):

1. A pessoa escolhe "Cartão de crédito" (padrão) ou "PIX". No cartão, "Pagar" valida os dados **só no navegador**; no PIX (simulado) não há formulário. Ao `pagamento` vai apenas a forma (`POST /api/v1/pagamentos/reserva/{reserva_id}` com `CARTAO_CREDITO` ou `PIX`). Como a transação nasce do evento `reserva.criada`, um 404 logo após reservar é repetido até ela existir; um 409 "forma já escolhida" (página recarregada) só passa a acompanhar.
2. O estado é consultado a cada segundo até `PAGO`, `RECUSADO`, `CANCELADO` (prazo vencido) ou `PENDENTE_VERIFICACAO`. O adquirente é simulado no serviço: totais terminados em `,13` ou `,66` são recusados e `,99` fica em verificação.
3. Aprovado, a página consulta `GET /api/v1/ingressos/meus-ingressos` até aparecer o ingresso da reserva e mostra o código assinado (`codigo_qr`) que a portaria valida.

Logado, o cabeçalho traz "Meus ingressos" (`/meus-ingressos`): a lista de `meus-ingressos` do serviço de ingresso, com filtro por situação (válidos, utilizados, cancelados). Cada ingresso traz `sessao_id` e `poltronas`; a página resolve no catálogo (`GET /sessoes/{id}`, `/filmes/{id}`, `/salas/{id}`, `/cinemas/{id}`, cada um consultado uma vez) o filme, o cinema, a sala e o horário. Válidos de sessões futuras vêm primeiro; o código da portaria só aparece nos válidos. Ingressos emitidos antes de o serviço de ingresso receber a sessão aparecem sem esses detalhes. Nos válidos com valor pago conhecido (`valor_total`), "Baixar ingresso (PDF)" gera o mesmo PDF da confirmação, com o total efetivamente pago. Detalhes em `specs/008-integracao-pagamento-notificacao/` e `specs/009-meus-ingressos/`.

O botão "Baixar ingresso (PDF)" gera, no próprio navegador (biblioteca `jspdf`, carregada só nesse momento), um PDF A4 com um ingresso por assento (filme, cinema, sala, dia, horário, assento, código do pedido e o código do ingresso para a portaria) e uma página de resumo de valores. Detalhes em `specs/006-ingresso-pdf/`.

Todas as páginas têm no cabeçalho (à esquerda, ao lado dos botões de conta) um ícone de casa que leva à página inicial, preservando aba e filtros da lista. Detalhes em `specs/007-icone-pagina-inicial/`.

Os dados são lidos das listagens públicas `GET /api/v1/filmes` e `GET /api/v1/cinemas`, percorrendo todas as páginas (100 itens por página). A página do cinema também usa `GET /api/v1/cinemas/{id}`, `/salas?cinema_id=`, `/sessoes?cinema_id=`. Filmes fora de cartaz e cinemas inativos não são exibidos. As imagens vêm de URLs remotas devolvidas pela API: `imagem_url` nos filmes e `logo_url` nos cinemas (sem URL, um substituto neutro é exibido).

## Estrutura

```
src/
├── api/          cliente do catálogo e tipos
├── dominio/      funções puras: normalização de texto, filtros, formatação
├── hooks/        useLista (carga/erro) e useAbaNaUrl
└── componentes/  PaginaInicial, Abas, AbaFilmes, AbaCinemas, cartões e estados
```
