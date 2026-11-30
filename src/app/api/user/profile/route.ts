import { proxyBackendApi } from '@/lib/backendApi';

export function GET(request: Request): Promise<Response> {
  return proxyBackendApi(request, 'user/profile', 'GET');
}

export function PATCH(request: Request): Promise<Response> {
  return proxyBackendApi(request, 'user/profile', 'PATCH');
}
