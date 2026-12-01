// Valores de EXPO_PUBLIC_* (.env local ou `env` do perfil no eas.json / variável do EAS).
// O Metro só embute variáveis lidas com process.env.EXPO_PUBLIC_<NOME> literal.

/** Endereço da API do ambiente. Vazio (Expo Go, testes) = o app roda nos mocks. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');

/** Chave X-Env-Key da API DEV/HOM. Esconde esses ambientes, não é segredo. Vazia em PROD. */
export const ENV_KEY = (process.env.EXPO_PUBLIC_ENV_KEY ?? '').trim();

/** Cada serviço escolhe o método _mock ou _real por esta chave. */
export const USE_MOCKS = API_URL === '';
