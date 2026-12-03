import { ApiError, apiFetch, getErrorMessage, setTokenProvider } from '@/services/apiClient';

const mockEnv = { API_URL: 'https://api.test', ENV_KEY: 'chave-dev' };
jest.mock('@/config/env', () => ({
  get API_URL() {
    return mockEnv.API_URL;
  },
  get ENV_KEY() {
    return mockEnv.ENV_KEY;
  },
}));

const fetchMock = jest.fn();
globalThis.fetch = fetchMock as unknown as typeof fetch;

function respond(status: number, body?: unknown, headers: Record<string, string> = {}) {
  const text = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: new Headers(headers),
    text: () => Promise.resolve(text),
  } as Response;
}

const lastCall = () => {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  return { url, init, headers: init.headers as Record<string, string> };
};

beforeEach(() => {
  fetchMock.mockReset();
  mockEnv.ENV_KEY = 'chave-dev';
  setTokenProvider(null);
});

describe('apiFetch', () => {
  it('chama a URL da API e devolve o JSON com a ETag', async () => {
    fetchMock.mockResolvedValue(respond(200, { ok: true }, { ETag: '"v1"' }));

    const result = await apiFetch<{ ok: boolean }>('/v1/itens');

    expect(lastCall().url).toBe('https://api.test/v1/itens');
    expect(result).toEqual({ status: 200, data: { ok: true }, etag: '"v1"', notModified: false });
  });

  it('manda X-Env-Key quando existe', async () => {
    fetchMock.mockResolvedValue(respond(200, {}));
    await apiFetch('/v1/itens');
    expect(lastCall().headers['X-Env-Key']).toBe('chave-dev');
  });

  it('não manda X-Env-Key quando está vazia (PROD)', async () => {
    mockEnv.ENV_KEY = '';
    fetchMock.mockResolvedValue(respond(200, {}));
    await apiFetch('/v1/itens');
    expect(lastCall().headers).not.toHaveProperty('X-Env-Key');
  });

  it('manda Bearer quando o getToken devolve token', async () => {
    setTokenProvider(async () => 'tok-1');
    fetchMock.mockResolvedValue(respond(200, {}));
    await apiFetch('/v1/me');
    expect(lastCall().headers.Authorization).toBe('Bearer tok-1');
  });

  it('não manda Bearer sem token nem nas rotas públicas', async () => {
    fetchMock.mockResolvedValue(respond(200, {}));
    setTokenProvider(async () => null);
    await apiFetch('/v1/me');
    expect(lastCall().headers).not.toHaveProperty('Authorization');

    const provider = jest.fn(async () => 'tok-1');
    setTokenProvider(provider);
    await apiFetch('/health', { auth: false });
    expect(lastCall().headers).not.toHaveProperty('Authorization');
    expect(provider).not.toHaveBeenCalled();
  });

  it('manda o corpo como JSON', async () => {
    fetchMock.mockResolvedValue(respond(201, { id: '1' }));
    await apiFetch('/v1/itens', { method: 'POST', body: { nome: 'a' } });
    const { init, headers } = lastCall();
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"nome":"a"}');
    expect(headers['Content-Type']).toBe('application/json');
  });

  it('manda If-None-Match e trata o 304', async () => {
    fetchMock.mockResolvedValue(respond(304));
    const result = await apiFetch('/v1/itens', { etag: '"v1"' });
    expect(lastCall().headers['If-None-Match']).toBe('"v1"');
    expect(result).toEqual({ status: 304, data: null, etag: '"v1"', notModified: true });
  });

  it('erro HTTP vira ApiError com status e a mensagem da API', async () => {
    fetchMock.mockResolvedValue(respond(409, { message: 'Já existe.' }));
    const error = await apiFetch('/v1/itens').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: 'http', status: 409, message: 'Já existe.' });
  });

  it('sem conexão vira ApiError network', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));
    await expect(apiFetch('/v1/itens')).rejects.toMatchObject({ kind: 'network' });
  });

  it('passa do tempo vira ApiError timeout', async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) =>
          init.signal?.addEventListener('abort', () => reject(new Error('abort'))),
        ),
    );
    await expect(apiFetch('/v1/itens', { timeoutMs: 10 })).rejects.toMatchObject({ kind: 'timeout' });
  });

  it.each([200, 500])('rede trava no corpo da resposta %i: vira ApiError timeout', async (status) => {
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) => ({
      ...respond(status),
      text: () =>
        new Promise((_resolve, reject) =>
          init.signal?.addEventListener('abort', () => reject(new Error('abort'))),
        ),
    }));
    const error = await apiFetch('/v1/itens', { timeoutMs: 10 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: 'timeout' });
  });

  it.each([200, 500])('conexão cai no corpo da resposta %i: vira ApiError network', async (status) => {
    fetchMock.mockResolvedValue({
      ...respond(status),
      text: () => Promise.reject(new TypeError('Network request failed')),
    });
    const error = await apiFetch('/v1/itens').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: 'network' });
  });

  it('desliga o timeout depois de ler o corpo', async () => {
    fetchMock.mockResolvedValue(respond(200, {}));
    await apiFetch('/v1/itens', { timeoutMs: 10 });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(lastCall().init.signal?.aborted).toBe(false);
  });
});

describe('getErrorMessage', () => {
  it('mostra a mensagem da API nos erros 4xx e de conexão', () => {
    expect(getErrorMessage(new ApiError('http', 'Já existe.', 409))).toBe('Já existe.');
    expect(getErrorMessage(new ApiError('network', 'Sem conexão com o servidor.'))).toBe(
      'Sem conexão com o servidor.',
    );
  });

  it('usa a mensagem genérica nos 5xx e em erros desconhecidos', () => {
    expect(getErrorMessage(new ApiError('http', 'stack trace', 500))).toBe(
      'Algo deu errado. Tente novamente.',
    );
    expect(getErrorMessage(new Error('x'), 'Falhou.')).toBe('Falhou.');
  });
});
