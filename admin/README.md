# admin

Painel administrativo da plataforma de ingressos, feito com Vite + React + TypeScript: menu lateral, tabelas,
formulários, avisos e diálogo de confirmação, em tema claro e em português.

As telas chamam a Servico-Catalogo API de verdade:

| Tela | Rota | Acesso |
|------|------|--------|
| Listagem (tabela, filtros, paginação) de `filmes`, `cinemas`, `salas`, `sessoes` | `/filmes`, `/cinemas`, `/salas`, `/sessoes` | pública |
| Detalhe do registro | `/<recurso>/:id` | pública |
| Criar | `/<recurso>/novo` | exige login |
| Editar (formulário pré-preenchido) | `/<recurso>/:id/editar` | exige login |
| Remover (botão + confirmação) | na listagem e no detalhe | exige login |
| Estado do serviço (`/health`) | `/estado` | pública |

Os botões **Entrar** e **Sair** ficam no cabeçalho. Salas e sessões escolhem cinema, filme e sala em listas (e salas
têm um editor de fileiras). Toda tela tem link direto e funciona com o botão voltar do navegador.

Pré-requisitos: Node.js 22.12+ e npm; para falar com a API, a plataforma no ar
(`cd ingressos-golang && docker compose up`, catálogo em `localhost:8082` e Keycloak em `localhost:8081`).

```
npm install        # instala as dependências
npm run dev        # servidor de desenvolvimento (http://localhost:5173)
npm test           # testes (lógica em node; componentes em jsdom)
npm run build      # checagem de tipos + build de produção em dist/
npm run preview    # serve o build de dist/
```

O catálogo não envia cabeçalhos CORS, então `npm run dev` e `npm run preview` encaminham `/catalogo` para
`localhost:8082` e `/identidade` para `localhost:8081` (veja `vite.config.ts`). A imagem de produção usa o `nginx.conf`
equivalente, que também devolve `index.html` para qualquer rota (links diretos).

## Login pela página do Keycloak

**Entrar** leva o navegador à tela de login nativa do realm `cinema` (client `cinema-app`, Authorization Code + PKCE).
Após autenticar, o Keycloak devolve o usuário a `/`; o painel troca o `code` por um bearer token, mantido só em memória
(um recarregamento da página exige novo login), e volta à tela em que a pessoa estava. Escrever no catálogo exige o
papel `catalogo-admin`; sem ele a API responde 403 e o painel mostra "sem permissão".

O Keycloak do `docker-compose.yml` usa `KC_HOSTNAME=http://keycloak:8081`, então o navegador precisa resolver `keycloak`:
adicione `127.0.0.1 keycloak` ao `/etc/hosts`. Para outro endereço, defina `VITE_KEYCLOAK_URL` (ex.: `http://localhost:8081`,
caso o `KC_HOSTNAME` seja ajustado em conformidade). Usuário de teste do realm: `ufsc`.

## Estrutura

```
src/api/         cliente HTTP, OIDC/PKCE, endpoints (tabela.ts), campos dos formulários, config dos recursos (recursos.ts)
src/sessao/      contexto de login, retorno do Keycloak, guarda de rotas de escrita
src/layout/      layout (cabeçalho, menu lateral) e avisos
src/componentes/ tabela, paginação, filtros, campos, editor de fileiras, diálogo de confirmação
src/telas/       listagem, detalhe, formulário, estado do serviço
```
