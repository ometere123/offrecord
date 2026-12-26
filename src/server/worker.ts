// The API. It reads the address of the endpoint and the body, and nothing else: no visitor address, no headers, no logs.
import { DurableObject } from 'cloudflare:workers';
import { NETWORKS, ready } from '../settings.ts';
import { Relay, type Answer, type Env, type Store } from './relay.ts';

type Bindings = Env & { RELAY: DurableObjectNamespace<RelayObject> };
const LIMIT = 16_000; // A sealed tip is about 4.5 KB as text.
const answer = (a: Answer) => new Response(JSON.stringify(a.body), { status: a.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });
const nothing = () => answer({ status: 404, body: { error: 'nothing_here' } });

/** One for each chain. It is the only thing that holds a wallet, so transactions always leave in order. */
export class RelayObject extends DurableObject<Bindings> {
  #relay?: Relay;
  async run(chain: 56 | 97, path: string, body: Record<string, unknown>): Promise<Answer> { await this.ctx.storage.put('chain', chain); return this.#for(chain).run(path, body); }
  async watch(chain: 56 | 97): Promise<void> { await this.ctx.storage.put('chain', chain); await this.#for(chain).watch().catch(() => {}); } // Five minutes later it tries again, from where it stopped.
  #for(chain: 56 | 97) { return (this.#relay ??= new Relay(this.ctx.storage as unknown as Store, this.env, chain, (to, init) => fetch(to, init), (p) => this.ctx.waitUntil(p))); }
  override async alarm() { await this.#for((await this.ctx.storage.get<56 | 97>('chain')) ?? 97).alarm(); }
}

export default {
  async fetch(request: Request, env: Bindings): Promise<Response> {
    const { pathname, searchParams } = new URL(request.url), path = /^\/v1\/([a-z]+)$/.exec(pathname)?.[1]; if (!path || (path === 'health') !== (request.method === 'GET') || (path !== 'health' && request.method !== 'POST')) return nothing();
    let body: Record<string, unknown> = {};
    if (path !== 'health') { try { const text = await request.text(); if (text.length > LIMIT) return answer({ status: 413, body: { error: 'too_big' } }); body = JSON.parse(text); if (typeof body !== 'object' || body === null || Array.isArray(body)) throw 0; } catch { return answer({ status: 400, body: { error: 'bad_request' } }); } }
    const chain = Number(path === 'health' ? (searchParams.get('chain') ?? 97) : body.chain); if ((chain !== 56 && chain !== 97) || (path !== 'health' && !ready(NETWORKS[chain]))) return nothing();
    try { return answer(await env.RELAY.get(env.RELAY.idFromName(String(chain))).run(chain, path, body)); } catch { return answer({ status: 502, body: { error: 'unavailable' } }); }
  },
  /** Every five minutes: note the payouts that did not come from us, while the public servers can still find them. */
  async scheduled(_: ScheduledController, env: Bindings): Promise<void> { await Promise.all(([97, 56] as const).filter((c) => ready(NETWORKS[c])).map((c) => env.RELAY.get(env.RELAY.idFromName(String(c))).watch(c))); },
} satisfies ExportedHandler<Bindings>;
