# Quickstart

1. Defina `PORTARIA_USER_PASSWORD` no `.env` (modelo em `.env.example`).
2. Instalação nova: `docker compose up --build` importa o usuário `portaria`. Instalação existente: crie-o com `kcadm.sh` (usuário `portaria`, papel `portaria-validar`) ou recrie o volume `keycloak-dados`.
3. `docker compose up -d --build admin` e abra http://localhost:5174/portaria; entre como `portaria`.
4. Cole o código de um ingresso de "Meus ingressos" (front) e valide: autorizado; valide de novo: já utilizado; um código falso: inválido.
5. Entre como `ufsc` e valide: "Sem permissão para validar".
6. Testes: `cd admin && npx vitest run src/api/portaria.test.ts src/telas/Portaria.test.tsx`.
