import { apiFetch } from '@/services/apiClient';
import { getApiStatus } from '@/services/statusService';

const mockEnv = { USE_MOCKS: true };
jest.mock('@/config/env', () => ({
  get USE_MOCKS() {
    return mockEnv.USE_MOCKS;
  },
}));
jest.mock('@/services/apiClient', () => ({ apiFetch: jest.fn() }));

const apiFetchMock = apiFetch as jest.MockedFunction<typeof apiFetch>;

beforeEach(() => apiFetchMock.mockReset());

describe('getApiStatus', () => {
  it('sem URL da API usa o mock e não chama a rede', async () => {
    mockEnv.USE_MOCKS = true;
    await expect(getApiStatus()).resolves.toEqual({ source: 'mock', status: 'ok' });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('com URL da API chama o /health sem token', async () => {
    mockEnv.USE_MOCKS = false;
    apiFetchMock.mockResolvedValue({
      status: 200,
      data: { status: 'Healthy' },
      etag: null,
      notModified: false,
    });

    await expect(getApiStatus()).resolves.toEqual({ source: 'api', status: 'Healthy' });
    expect(apiFetchMock).toHaveBeenCalledWith('/health', expect.objectContaining({ auth: false }));
  });
});
