# Template App

<!-- template:inicio -->

> **Template de app Expo da SoUnLab.** Este bloco some quando o `npm run init` roda.
>
> **Criar um app novo:**
>
> 1. No GitHub, **Use this template → Create a new repository** na org `soun-lab`, **privado**.
> 2. Clone e, na raiz, rode `npm run init`. Ele pergunta o nome do repositório, a pasta do app (também o slug do Expo), o nome exibido, o bundle id, a conta do Expo e o dono do código. Depois troca os marcadores, renomeia a pasta `template-app/` e apaga o que é só do template (o próprio script, o `package.json` da raiz e a workflow `template.yml`).
> 3. `cd <pasta> && npm install && npm test`, commit e push no `main`.
> 4. Crie as branches `develop` e `homolog` a partir do `main` e deixe `homolog` como padrão.
> 5. `npx eas-cli@latest init` na pasta do app, para ligar ao projeto no EAS (grava o `projectId` no `app.json`).
> 6. Cadastre os secrets (tabela abaixo) com `scripts/cadastrar-secrets.sh` do `soun-lab/.github`.
> 7. Preencha a `EXPO_PUBLIC_API_URL` de cada perfil no `eas.json` quando a API existir. Vazia, o app roda nos mocks.
>
> **O que já vem:** Expo SDK 58 com expo-router, `typedRoutes` e React Compiler; tudo em `src/` com alias `@/*`; `apiClient` (URL, `X-Env-Key`, timeout, ETag/304, erro tipado e `getToken` plugável) com testes; serviço de exemplo `_mock`/`_real`; ESLint + Prettier; perfis `preview`/`homolog`/`production`; workflows que chamam `soun-lab/workflows@v1`; CODEOWNERS e Dependabot.
>
> **Manter o template:** PR para o `main`. O CI roda o app (`ci.yml`) e um repositório novo gerado pelo init numa cópia (`template.yml`): nenhum marcador pode sobrar e o app gerado tem que passar em lint, typecheck e testes. Marcadores: `template-app-expo`, `template-app`, `templateapp`, `Template App` e `com.sounprojects.templateapp`.

<!-- template:fim -->

App Expo (React Native + TypeScript + Expo Router). O código fica em [`template-app/`](template-app/).

## Esteira (GitHub Actions)

As workflows deste repositório só chamam as esteiras de [`soun-lab/workflows`](https://github.com/soun-lab/workflows) (`@v1`). Cada build no EAS é cara (fila e cota do plano Free), por isso as features se acumulam numa release e a publicação em DEV só acontece quando a release é aprovada.

```
feature/FT-NN ──push──► PR automático ──► release_V<versão>   (CI no PR; merge sem build)
                                              │ push na release
                                              ▼
                   PR [RELEASE] release_V<versão> → develop    (aberto e atualizado sozinho)
                                              │ merge = aprovação
                                              ▼
                   Deploy DEV: build EAS (APK) + Firebase App Distribution
                                              │ sucesso
                                              ▼
                   PR release_V<versão> → main
```

| Workflow                      | Gatilho                                   | O que faz                                                                                     |
| ----------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------- |
| `auto-pr-release.yml`         | push em `feature/**`                      | Cria `release_V<versão>` a partir do `develop` se não existir e abre o PR da feature para ela |
| `auto-pr-release-develop.yml` | push em `release_V*`                      | Abre ou atualiza o PR `release_V* → develop` com a lista do que entrou                        |
| `ci.yml`                      | PR para `develop`, `release_V*` ou `main` | Lint, typecheck, testes, Expo Doctor e export web                                             |
| `deploy-dev.yml`              | merge de `release_V*` → `develop`         | Build EAS (perfil `preview`) + Firebase App Distribution; depois abre o PR para o `main`      |

### Branches

| Branch                     | Papel                                                        |
| -------------------------- | ------------------------------------------------------------ |
| `main`                     | Produção (só recebe releases testadas em DEV)                |
| `homolog`                  | Homologação (branch padrão do repositório)                   |
| `develop`                  | DEV; o merge de uma `release_V*` aqui publica o APK de teste |
| `release_V<versão>`        | Acumula as features da versão do `template-app/package.json` |
| `feature/FT-<n>_descricao` | Uma por card do Kanban (`FT-<n>` = código do card)           |

### No dia a dia

- **Nova feature:** crie `feature/FT-<n>_descricao` a partir da release atual e faça push. O PR para a release abre sozinho.
- **Publicar em DEV:** faça o merge do PR `[RELEASE] release_V<versão> → develop`. O APK chega aos testadores pelo Firebase App Distribution.
- **Próxima release:** suba a `version` em `template-app/package.json` e `template-app/app.json`. A primeira feature com a versão nova cria a `release_V<nova>`.
- Um merge no `develop` que não venha de uma `release_V*` não gera build.
- Commits em [Conventional Commits](https://www.conventionalcommits.org/pt-br/): `feat:`, `fix:`, `chore:`, `docs:`, `test:`, `ci:`.

### Secrets necessários

Cadastre no repositório com `scripts/cadastrar-secrets.sh` do `soun-lab/.github` (pede cada valor sem mostrar na tela):

| Secret                | Para quê                                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `EXPO_TOKEN`          | Build no EAS                                                                                                              |
| `GH_PAT`              | PAT classic com `repo` e `workflow`: cria a release e abre os PRs automáticos                                             |
| `FIREBASE_TOKEN`      | `firebase login:ci`, para o App Distribution                                                                              |
| `FIREBASE_APP_ID_DEV` | App ID Android do projeto Firebase DEV                                                                                    |
| `API_ENV_KEY_DEV`     | Opcional. Chave `X-Env-Key` da API DEV; o deploy copia para a variável `EXPO_PUBLIC_ENV_KEY` do ambiente `preview` no EAS |

### Perfis do EAS

| Perfil       | Ambiente | Build                                    |
| ------------ | -------- | ---------------------------------------- |
| `preview`    | DEV      | APK interno (é o que a esteira gera)     |
| `homolog`    | HOM      | APK interno                              |
| `production` | PROD     | App bundle, versão incrementada pelo EAS |

A `EXPO_PUBLIC_API_URL` de cada perfil fica no `eas.json`. A `EXPO_PUBLIC_ENV_KEY` fica nas variáveis do EAS, nunca em arquivo. O perfil `homolog` usa o ambiente de variáveis `preview` do EAS; se a chave de HOM for outra, crie um ambiente próprio no EAS e troque o `environment` do perfil.

## Rodar local

```sh
cd template-app
cp .env.example .env   # URL vazia = mocks; aponte para a API quando quiser
npm install
npm start
```

| Comando             | O que faz                                |
| ------------------- | ---------------------------------------- |
| `npm run lint`      | ESLint com a config da Expo              |
| `npm run typecheck` | Checa os tipos (TypeScript)              |
| `npm test`          | Testes (Jest + jest-expo)                |
| `npm run format`    | Prettier                                 |
| `npm run doctor`    | Expo Doctor: versões e config do projeto |

## Estrutura

```
template-app/src/
  app/         rotas (Expo Router); só telas e _layout aqui
  components/  componentes de UI
  config/      env.ts: EXPO_PUBLIC_API_URL, EXPO_PUBLIC_ENV_KEY e USE_MOCKS
  constants/   tema (cores, espaçamentos)
  context/     providers
  hooks/       hooks
  services/    apiClient e serviços (fooMock / fooReal), testes em __tests__/
  types/       tipos
  utils/       funções puras
```

- **Mocks:** sem `EXPO_PUBLIC_API_URL`, `USE_MOCKS` fica `true` e cada serviço usa o seu `fooMock()`. Com URL, usa o `fooReal()`.
- **API:** tudo passa por `apiFetch` (`src/services/apiClient.ts`). O login do produto registra o token com `setTokenProvider(() => ...)`.
- **Testes:** `__tests__/<arquivo>-test.ts(x)` ao lado do código.

App ID (Android/iOS): `com.sounprojects.templateapp`.
