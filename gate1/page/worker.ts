// Gate 1 stand-in for "our API". No key, no wallet, no storage, no logs. It never reads the caller's address.
export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === 'GET' && new URL(request.url).pathname === '/v1/health') return Response.json({ ok: true, service: 'offrecord-gate1' }, { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });
    return new Response('Not found', { status: 404, headers: { 'x-robots-tag': 'noindex, nofollow' } });
  },
};
