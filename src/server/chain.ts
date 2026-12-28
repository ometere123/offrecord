// The API's own calls to BNB Chain. If one server fails, it asks the other.
import type { Hex } from 'viem';
import type { Network } from '../settings.ts';
import { refusal } from '../abi.ts';

export class Refused extends Error { word: string; constructor(word: string) { super(word); this.word = word; } }
type Reply = { result?: unknown; error?: { code?: number; message?: string; data?: unknown } };

export class Chain {
  readonly net: Network; readonly call: typeof fetch;
  constructor(net: Network, call: typeof fetch) { this.net = net; this.call = call; }
  /** The contract's refusals are thrown as Refused, with the contract's own word. Anything else means a server problem. */
  async rpc<T>(method: string, params: unknown[], servers: readonly string[] = this.net.servers): Promise<T> {
    let last = 'no answer';
    for (const server of servers) {
      try {
        const r = await this.call(server, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(8000) });
        const a = (await r.json()) as Reply;
        if (!a.error) return a.result as T;
        const word = refusal(typeof a.error.data === 'object' ? (a.error.data as { data?: unknown } | null)?.data : a.error.data);
        if (word) throw new Refused(word);
        last = String(a.error.message ?? 'refused').slice(0, 120);
      } catch (e) { if (e instanceof Refused) throw e; last = String((e as Error)?.message ?? e).slice(0, 120); }
    }
    throw new Error(last);
  }
  /** For things that one server may not have seen yet: asks each in turn until one has a real answer. */
  async firstReal<T>(method: string, params: unknown[], real: (v: T) => boolean = (v) => v != null): Promise<T | undefined> { for (const server of this.net.servers) { const v = await this.rpc<T>(method, params, [server]).catch(() => undefined); if (v != null && real(v)) return v; } return undefined; }
  view(to: Hex, data: Hex, from?: Hex) { return this.rpc<Hex>('eth_call', [{ to, data, ...(from ? { from } : {}) }, 'latest']); }
}
