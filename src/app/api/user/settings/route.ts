import { proxyBackendApi } from '@/lib/backendApi';

export function GET(request: Request): Promise<Response> {
  return proxyBackendApi(request, 'user/settings', 'GET');
}

export function PATCH(request: Request): Promise<Response> {
  return proxyBackendApi(request, 'user/settings', 'PATCH');
}
