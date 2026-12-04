# Research: Portaria

## Decisão: usuário de realm `portaria` + login normal do painel
- **Por quê**: o papel `portaria-validar` já é a regra no serviço; dar o papel a uma pessoa evita guardar o segredo do `portaria-svc` no navegador.
- **Alternativas**: client credentials no navegador (expõe segredo); proxy no back-end trocando o token (serviço novo).

## Decisão: realm importado + aplicação ao vivo
- **Por quê**: `--import-realm` só roda com o realm ausente. Para instalações existentes, o usuário é criado com `kcadm.sh` (ou `docker compose down -v`, que apaga todos os volumes).
