import { proxyBackendApi } from '@/lib/backendApi';

export function POST(request: Request): Promise<Response> {
  return proxyBackendApi(request, 'auth/signout', 'POST', { forwardAuthorization: false });
}
