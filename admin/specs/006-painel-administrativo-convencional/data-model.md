# Data Model: Painel Administrativo Convencional

Estruturas em memória (TypeScript); nada é persistido. Os dados de negócio são os do catálogo (sem mudança de contrato); abaixo, só o que o painel acrescenta.

## Recurso (configuração declarativa — `recursos.ts`)

| Atributo | Descrição |
|----------|-----------|
| `controller` | `filmes` \| `cinemas` \| `salas` \| `sessoes` (já existente em `tabela.ts`) |
| `rotulo` / `rotuloSingular` | nomes em português para menu e títulos ("Filmes"/"Filme") |
| `rota` | caminho base (`/filmes`) |
| `colunas` | lista de `{ titulo, valor(registro) → string, classe? }` para a tabela |
| `detalhes` | lista de `{ titulo, valor(registro) → string }` para a tela de detalhe |
| `filtros` | lista de `{ chave, rotulo, tipo: 'opcao'\|'data'\|'relacionado', opcoes?, relacionado? }` |
| `formularioCriar` / `formularioEditar` | `CampoDef[]` (de `formularios.ts`) |
| `relacionados` | para campos `uuid`: `{ chave → { controller, rotuloItem(registro) } }` (ex.: `cinema_id` → cinemas pelo nome) |
| `descricaoRemocao(registro)` | texto da confirmação ("Remover o filme «X»?") |

## SessaoUsuario (contexto React)

| Atributo | Descrição |
|----------|-----------|
| `token` | `string \| null`, só em memória |
| `usuario` | nome exibível extraído do token (ou `null`) |
| `entrar()` | grava rota atual em `sessionStorage`, redireciona ao Keycloak |
| `sair()` | zera o token |
| `expirar()` | zera o token ao receber 401 e dispara aviso "entre novamente" |

Transições: `anonima` → (retorno do login com sucesso) → `autenticada` → (sair \| 401) → `anonima`. Recarregar a página volta a `anonima`.

## EstadoRemoto\<T\>

`{ fase: 'carregando' } | { fase: 'ok', dados: T } | { fase: 'erro', mensagem: string, status?: number }` — usado por listagem, detalhe, edição (pré-carga) e estado do serviço.

## ErroApi

`{ status, titulo, detalhe?, porCampo: Record<chave, mensagem>, geral: string[] }` — derivado do corpo de erro da API (`title`, `detail`, `errors[]`), usado para mostrar erros junto dos campos e avisos gerais.

## EstadoFormulario

| Atributo | Descrição |
|----------|-----------|
| `valores` | `Record<chave, string \| boolean>` (e lista de `Fileira` para `fileiras`) |
| `erros` | `Record<chave, string>` (de `converter` ou da API) |
| `enviando` | bloqueia duplo envio (edge case) |

Envio: `converter` em todos os campos → se houver erros, nenhum envio; senão `montarCorpo` → `POST`/`PUT`.

## Paginação/Filtros (na query string)

`page`, `page_size` e as chaves de filtro do recurso; a página lida da resposta `{ itens[], pagina: { pagina, tamanho, total, tem_proxima } }`.
