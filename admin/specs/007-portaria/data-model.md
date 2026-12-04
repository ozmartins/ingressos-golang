# Data Model

Sem armazenamento novo.

- **Veredito** (front): `autorizado {mensagem, ingressoId, utilizadoEm}` | `ja-utilizado {mensagem}` | `desconhecido {mensagem}` | `nao-autenticado` | `sem-permissao` | `limite {segundos|null}` | `erro {status}`.
- **Registro do histórico**: `{id, codigo, veredito, em}`; no máximo 8, só em memória.
- **Usuário Keycloak** `portaria`: papéis `default-roles-cinema` e `portaria-validar`; senha `PORTARIA_USER_PASSWORD`.
