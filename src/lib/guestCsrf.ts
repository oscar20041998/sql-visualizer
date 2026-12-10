const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function isSameOriginMutation(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (SAFE_METHODS.has(method)) return true;
  if (request.headers.get('sec-fetch-site')?.toLowerCase() === 'cross-site') return false;

  const origin = request.headers.get('origin');
  if (!origin) return false;

  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.origin === origin && parsedOrigin.origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}
