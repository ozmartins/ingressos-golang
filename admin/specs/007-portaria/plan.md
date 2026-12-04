# Implementation Plan: Tela de Portaria no painel administrativo

**Branch**: `007-portaria` (sem branch própria; direto na `master`) | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Summary

Novo cliente `src/api/portaria.ts` (`validarIngresso` → `Veredito` tipado) sobre o `chamar` existente, que passa a expor o `Retry-After`. `Base` ganha `notificacao`. A tela `src/telas/Portaria.tsx` (rota `/portaria` dentro de `ExigeSessao`, item no `MenuLateral`) mostra o veredito e um histórico em memória. No Keycloak, o usuário `portaria` entra em `catalogo/keycloak/realm-cinema.json` com `${PORTARIA_USER_PASSWORD}`; o compose repassa a variável ao Keycloak e o admin passa a depender da notificação saudável.

## Technical Context

**Language/Version**: TypeScript, React 19, react-router (existentes)
**Primary Dependencies**: nenhuma nova
**Storage**: nenhum (histórico em estado React)
**Testing**: Vitest + Testing Library (`src/api/portaria.test.ts`, `src/telas/Portaria.test.tsx`)
**Constraints**: sem CORS → proxy `/notificacao` (Vite: `localhost:8084`; nginx: `notificacao:8080`); rate limit por IP na notificação (429)

## Constitution Check

Sem constituição preenchida: sem gates. **Sem violações.**

## Project Structure

```text
admin/
├── src/api/cliente.ts        # Base.notificacao; RespostaBruta.retryAfter
├── src/api/portaria.ts       # NOVO
├── src/telas/Portaria.tsx    # NOVO
├── src/App.tsx, src/layout/MenuLateral.tsx
├── src/estilos.css           # .portaria__form, .veredito--ok/recusa/aviso
├── vite.config.ts, nginx.conf
catalogo/keycloak/realm-cinema.json   # usuário portaria
docker-compose.yml, .env.example      # PORTARIA_USER_PASSWORD; admin depende de notificacao
```

## Complexity Tracking

Sem desvios.
