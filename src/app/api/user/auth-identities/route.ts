import { proxyBackendApi } from '@/lib/backendApi';

export function POST(request: Request): Promise<Response> {
  return proxyBackendApi(request, 'user/auth-identities', 'POST');
}
