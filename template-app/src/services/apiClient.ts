// Cliente único da API. Cada produto liga o login com setTokenProvider (Firebase, JWT próprio...).
import { API_URL, ENV_KEY } from '@/config/env';

export const DEFAULT_TIMEOUT_MS = 15_000;

export type ApiErrorKind = 'http' | 'timeout' | 'network';

/** Erro tipado: `kind` diz se a API respondeu (http), demorou (timeout) ou não foi alcançada (network). */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number;
  readonly body: unknown;

  constructor(kind: ApiErrorKind, message: string, status = 0, body?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.body = body;
  }
}

export type TokenProvider = () => Promise<string | null | undefined>;

let tokenProvider: TokenProvider | null = null;

/** O login do produto registra aqui como obter o token. `null` desliga o Bearer. */
export function setTokenProvider(provider: TokenProvider | null): void {
  tokenProvider = provider;
}

export interface ApiRequest {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Vai como JSON. */
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  /** ETag guardada da última resposta: a API devolve 304 se nada mudou. */
  etag?: string | null;
  /** false nas rotas públicas: não pede token. */
  auth?: boolean;
}

export interface ApiResponse<T> {
  status: number;
  /** null no 304 e nas respostas sem corpo. */
  data: T | null;
  etag: string | null;
  notModified: boolean;
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Chama `${API_URL}${path}` com X-Env-Key (se houver), Bearer (se houver token), timeout e ETag. */
export async function apiFetch<T>(path: string, request: ApiRequest = {}): Promise<ApiResponse<T>> {
  const { method = 'GET', body, timeoutMs = DEFAULT_TIMEOUT_MS, etag, auth = true } = request;
  const headers: Record<string, string> = { Accept: 'application/json', ...request.headers };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  // DEV e HOM respondem 404 sem esse header; PROD não usa.
  if (ENV_KEY) headers['X-Env-Key'] = ENV_KEY;
  if (etag) headers['If-None-Match'] = etag;
  if (auth && tokenProvider) {
    const token = await tokenProvider();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  let data: unknown = null;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    // O timeout continua ligado: a rede também pode travar no meio do corpo.
    if (response.status !== 304) data = await readBody(response);
  } catch {
    throw controller.signal.aborted
      ? new ApiError('timeout', 'O servidor demorou para responder.')
      : new ApiError('network', 'Sem conexão com o servidor.');
  } finally {
    clearTimeout(timer);
  }

  const responseEtag = response.headers?.get('ETag') ?? null;
  if (response.status === 304) {
    return { status: 304, data: null, etag: responseEtag ?? etag ?? null, notModified: true };
  }
  if (!response.ok) {
    const message = (data as { message?: unknown } | null)?.message;
    throw new ApiError(
      'http',
      typeof message === 'string' ? message : `A API respondeu ${response.status}.`,
      response.status,
      data,
    );
  }
  return { status: response.status, data: data as T, etag: responseEtag, notModified: false };
}

/** Mensagem para mostrar na tela. */
export function getErrorMessage(error: unknown, fallback = 'Algo deu errado. Tente novamente.'): string {
  return error instanceof ApiError && (error.kind !== 'http' || error.status < 500)
    ? error.message
    : fallback;
}
