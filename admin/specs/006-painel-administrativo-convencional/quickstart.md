# Quickstart: Painel Administrativo Convencional

## Pré-requisitos

- Node.js 22.12+ e npm; `cd ingressos-golang/admin && npm install`.
- Plataforma no ar (`cd ingressos-golang && docker compose up`): catálogo em `localhost:8082`, Keycloak em `localhost:8081`; `127.0.0.1 keycloak` no `/etc/hosts` para o login (ver README).

## Verificação automática

```
cd ingressos-golang/admin
npm test          # lógica pura (node) + componentes (jsdom)
npm run build     # tsc estrito + build de produção; deve sair com 0
```

## Roteiro manual (`npm run dev`, http://localhost:5173)

1. **US1 — navegar**: abrir `/`; deve cair em Filmes com tabela. Clicar em Cinemas, Salas, Sessões: cada tabela aparece com cabeçalhos em português e datas/preços formatados. Nenhum visual de terminal (SC-004). Abrir um registro → detalhe.
2. **Estados**: com o catálogo parado (`docker compose stop catalogo`), recarregar uma listagem → mensagem de erro com **Tentar de novo**; religar e tentar de novo → tabela.
3. **US2 — login**: **Entrar** → página do Keycloak (usuário `ufsc`) → volta ao painel na mesma tela, cabeçalho com o nome. **Sair** → botões de escrita somem.
4. **US3 — escrita** (autenticada): **Novo** em Filmes, enviar vazio → todos os obrigatórios sinalizados de uma vez; preencher e salvar → aviso de sucesso e registro na lista; **Editar** → campos preenchidos, salvar; **Remover** → diálogo; **Cancelar** não remove, **Remover** remove.
5. **Sala**: criar sala escolhendo o cinema numa lista e adicionando 2 fileiras; **Sessão**: criar escolhendo filme e sala em listas.
6. **Erros da API**: remover um cinema com salas → mensagem da API, registro permanece.
7. **US4**: `/estado` mostra saudável; com o catálogo parado, mostra indisponível sem travar o menu.
8. **Responsivo/teclado**: larguras 360/768/1280 px (DevTools): menu recolhe, sem rolagem horizontal da página; navegar e enviar um formulário só com teclado.
9. **Links diretos**: colar `/salas/<id>/editar` numa nova aba → login pedido (anônima) e retorno à mesma tela após entrar; botão voltar funciona.

## Implantação

`docker compose up --build admin` — sem mudança em `Dockerfile`/`nginx.conf`; conferir `/filmes` por link direto (fallback de SPA).
