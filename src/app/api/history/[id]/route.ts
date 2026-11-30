import { proxyBackendApi } from '@/lib/backendApi';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await context.params;
  if (!id.trim()) return Response.json({ error: 'History id is required.' }, { status: 400 });
  return proxyBackendApi(request, `history/${encodeURIComponent(id)}`, 'DELETE');
}
