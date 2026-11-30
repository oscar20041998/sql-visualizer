import { proxyBackendApi } from '@/lib/backendApi';

export function GET(request: Request): Promise<Response> {
  const search = new URL(request.url).searchParams;
  const params = new URLSearchParams();
  for (const key of ['page', 'size', 'query']) {
    const value = search.get(key);
    if (value !== null) params.set(key, value);
  }
  return proxyBackendApi(request, `history?${params.toString()}`, 'GET');
}

export function POST(request: Request): Promise<Response> {
  return proxyBackendApi(request, 'history', 'POST');
}

export function DELETE(request: Request): Promise<Response> {
  return proxyBackendApi(request, 'history', 'DELETE');
}
