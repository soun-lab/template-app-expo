// Serviço de exemplo no padrão _mock/_real: a tela chama getApiStatus() e não sabe de onde vem.
import { USE_MOCKS } from '@/config/env';
import { apiFetch } from '@/services/apiClient';

export interface ApiStatus {
  source: 'mock' | 'api';
  status: string;
}

export async function getApiStatusMock(): Promise<ApiStatus> {
  return { source: 'mock', status: 'ok' };
}

export async function getApiStatusReal(): Promise<ApiStatus> {
  const { data } = await apiFetch<{ status?: string }>('/health', { auth: false, timeoutMs: 8_000 });
  return { source: 'api', status: data?.status ?? 'ok' };
}

export function getApiStatus(): Promise<ApiStatus> {
  return USE_MOCKS ? getApiStatusMock() : getApiStatusReal();
}
