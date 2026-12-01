# Template App

@template-app/AGENTS.md

## Convenções do repositório

- Sempre responder em português do Brasil.
- Fluxo: `feature/FT-<n>_descricao` → `release_V<versão>` → `develop` → `main` (ver o README). Nunca commitar direto em `develop`, `homolog`, `release_V*` ou `main`.
- Commits em Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `ci:`).
- Código em `template-app/src/` com o alias `@/*`. Rotas só em `src/app/`.
- Chamadas à API só pelo `apiFetch` (`src/services/apiClient.ts`). Serviços com `fooMock()` / `fooReal()` escolhidos por `USE_MOCKS`.
- Testes em `__tests__/<arquivo>-test.ts(x)` ao lado do código.
- Nenhuma chave, token ou valor de secret em arquivo. `EXPO_PUBLIC_ENV_KEY` vem das variáveis do EAS.
- Antes de dizer que terminou: `npm run lint`, `npm run typecheck` e `npm test` na pasta do app.
- O app abre no Android e no iPhone: confira telas pequenas e os temas claro e escuro.
