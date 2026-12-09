type BackendMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/**
 * Forwards auth/profile requests to the configured Java API without exposing its base URL to the
 * browser. Paths are fixed by the route handlers and are never taken from user input.
 */
export async function proxyBackendApi(
  request: Request,
  endpoint: string,
  method: BackendMethod,
  options?: { forwardAuthorization?: boolean }
): Promise<Response> {
  const configuredBaseUrl = process.env.API_BASE_URL?.trim();
  if (!configuredBaseUrl) {
    return Response.json({ error: 'Backend API is not configured.' }, { status: 503 });
  }

  let destination: URL;
  try {
    const baseUrl = new URL(configuredBaseUrl);
    if (
      (baseUrl.protocol !== 'http:' && baseUrl.protocol !== 'https:') ||
      baseUrl.username ||
      baseUrl.password
    ) {
      return Response.json({ error: 'Backend API configuration is invalid.' }, { status: 500 });
    }

    const basePath = baseUrl.pathname.replace(/\/+$/, '');
    destination = new URL(`${basePath}/${endpoint.replace(/^\/+/, '')}`, baseUrl.origin);
  } catch {
    return Response.json({ error: 'Backend API configuration is invalid.' }, { status: 500 });
  }

  const headers = new Headers({ accept: 'application/json' });
  const contentType = request.headers.get('content-type');
  const authorization = request.headers.get('authorization');
  if (contentType) headers.set('content-type', contentType);
  if (authorization && options?.forwardAuthorization !== false) {
    headers.set('authorization', authorization);
  }

  let body: string | undefined;
  if (method !== 'GET' && method !== 'DELETE') {
    try {
      body = await request.text();
    } catch {
      return Response.json({ error: 'Unable to read request body.' }, { status: 400 });
    }
  }

  let backendResponse: Response;
  try {
    backendResponse = await fetch(destination, {
      method,
      headers,
      ...(body === undefined ? {} : { body }),
      cache: 'no-store',
    });
  } catch {
    return Response.json({ error: 'Backend API is unavailable.' }, { status: 502 });
  }

  const responseHeaders = new Headers({ 'cache-control': 'no-store' });
  const backendContentType = backendResponse.headers.get('content-type');
  const wwwAuthenticate = backendResponse.headers.get('www-authenticate');
  if (backendContentType) responseHeaders.set('content-type', backendContentType);
  if (wwwAuthenticate) responseHeaders.set('www-authenticate', wwwAuthenticate);

  const responseBody =
    backendResponse.status === 204 ||
    backendResponse.status === 205 ||
    backendResponse.status === 304
      ? null
      : await backendResponse.arrayBuffer();
  return new Response(responseBody, {
    status: backendResponse.status,
    headers: responseHeaders,
  });
}
