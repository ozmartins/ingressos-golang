# Contrato de telas e rotas

Interface exposta ao usuário (navegador). A API consumida é a do catálogo, sem alterações (contratos em `catalogo/internal/adapter/http/openapi/openapi.yaml`).

## Rotas

| Rota | Tela | Acesso |
|------|------|--------|
| `/` | Redireciona para `/filmes`; também recebe o retorno do login (`?code&state` ou `?error`) | público |
| `/filmes`, `/cinemas`, `/salas`, `/sessoes` | Listagem (tabela, filtros, paginação; botão **Novo** se autenticada) | leitura pública |
| `/<recurso>/:id` | Detalhe (campos formatados; botões **Editar**/**Remover** se autenticada) | leitura pública |
| `/<recurso>/novo` | Formulário de criação | exige sessão |
| `/<recurso>/:id/editar` | Formulário de edição pré-preenchido | exige sessão |
| `/estado` | Estado do serviço (equivale a `health`) | público |
| `*` | "Página não encontrada" com link ao início | — |

Rotas "exige sessão" sem login mostram um bloco "Entre para continuar" com botão **Entrar** (guarda a rota para o retorno).

## Layout

- **Cabeçalho**: título do painel, botão de menu (telas estreitas), área de sessão: **Entrar** (anônima) ou `<usuário>` + **Sair** (autenticada).
- **Menu lateral**: Filmes, Cinemas, Salas, Sessões, Estado do serviço; item ativo destacado (`aria-current="page"`); recolhido em < 768 px.
- **Avisos**: região `aria-live`; sucesso desaparece sozinho, erro permanece até dispensar.

## Mapeamento comando do terminal → ação do painel

| Terminal | Painel |
|----------|--------|
| `<recurso> listar [filtros] [page=N]` | Tela de listagem + filtros + paginação |
| `<recurso> obter <id>` | Clique na linha → detalhe |
| `<recurso> criar` | **Novo** → formulário |
| `<recurso> atualizar <id>` | **Editar** → formulário pré-preenchido |
| `<recurso> remover <id>` | **Remover** → diálogo de confirmação |
| `health` | `/estado` |
| `login` / `logout` | **Entrar** / **Sair** |
| `login <client_id> <client_secret>` | removido |
| `help`, `clear`, `exit` | removidos (sem equivalente necessário) |

## Comportamentos obrigatórios por tela

- **Listagem**: estados carregando / vazio (com **Novo** se autenticada) / erro (com **Tentar de novo**); tabela rola na horizontal dentro do seu contêiner; link na linha para o detalhe.
- **Formulário**: rótulos associados (`<label for>`), obrigatoriedade indicada, valor padrão pré-selecionado, erros junto de cada campo (`aria-describedby`), foco no primeiro campo inválido ao enviar, botão **Salvar** desabilitado enquanto envia, **Cancelar** volta sem enviar; sucesso → volta à listagem com aviso.
- **Sala**: editor de fileiras (adicionar/remover linha: letra, assentos, tipo) apenas na criação.
- **Remoção**: `<dialog>` modal com foco no botão **Cancelar**, texto identificando o registro, **Remover** em destaque de perigo; Esc cancela; 409/erro da API mostrados e registro permanece.
- **401/403 da API**: sessão é zerada (401) e aviso "entre novamente"; 403 mostra "sem permissão para esta operação".
