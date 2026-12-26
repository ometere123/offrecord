// The company's own browser wallet, found the standard way (EIP-6963). No wallet kit, and nothing is loaded from another site.
import { useSyncExternalStore } from 'react';
import { numberToHex, stringToHex, type Hex } from 'viem';
import type { Network } from '../../../settings';

type Provider = { request(q: { method: string; params?: unknown[] }): Promise<unknown>; on?(event: string, f: () => void): void; removeListener?(event: string, f: () => void): void };
export type Wallet = { id: string; name: string; provider: Provider };

let found: Wallet[] = [], listening = false; const watchers = new Set<() => void>(), none: Wallet[] = [];
const add = (w: Wallet) => { if (!found.some((f) => f.id === w.id)) { found = [...found, w]; for (const f of watchers) f(); } };
function listen() {
  if (listening) return; listening = true;
  window.addEventListener('eip6963:announceProvider', (e) => { const d = (e as CustomEvent<{ info: { uuid: string; name: string }; provider: Provider }>).detail; if (d?.info && d.provider) add({ id: d.info.uuid, name: String(d.info.name).slice(0, 40), provider: d.provider }); });
  window.dispatchEvent(new Event('eip6963:requestProvider'));
  setTimeout(() => { const old = (window as unknown as { ethereum?: Provider }).ethereum; if (!found.length && old) add({ id: 'old', name: 'Browser wallet', provider: old }); }, 600); // Wallets from before that standard.
}
export const useWallets = () => useSyncExternalStore((f) => { listen(); watchers.add(f); return () => watchers.delete(f); }, () => found, () => none);

/** Plain words for the two things wallets say most. */
export const said = (e: unknown) => { const x = e as { code?: number; message?: string }; return x?.code === 4001 || /reject|denied/i.test(x?.message ?? '') ? 'You closed the wallet window. Nothing was sent.' : (x?.message ?? String(e)).slice(0, 200); };
export const accountOf = async (w: Wallet) => { const [a] = (await w.provider.request({ method: 'eth_requestAccounts' })) as Hex[]; if (!a) throw new Error('The wallet shared no address.'); return a; };
export async function switchTo(w: Wallet, on: Network) {
  const chainId = numberToHex(on.chain); if (Number(await w.provider.request({ method: 'eth_chainId' })) === on.chain) return;
  try { await w.provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] }); }
  catch (e) { if ((e as { code?: number }).code === 4001) throw e; await w.provider.request({ method: 'wallet_addEthereumChain', params: [{ chainId, chainName: on.name, nativeCurrency: { name: on.near ? 'BNB' : 'Test BNB', symbol: on.near ? 'BNB' : 'tBNB', decimals: 18 }, rpcUrls: [...on.servers], blockExplorerUrls: [on.explorer] }] }); }
  if (Number(await w.provider.request({ method: 'eth_chainId' })) !== on.chain) throw new Error(`Your wallet is on another network. Switch it to ${on.name}.`);
}
export const sign = (w: Wallet, who: Hex, text: string) => w.provider.request({ method: 'personal_sign', params: [stringToHex(text), who] }) as Promise<Hex>;
export const send = async (w: Wallet, on: Network, from: Hex, to: Hex, data: Hex) => { await switchTo(w, on); return w.provider.request({ method: 'eth_sendTransaction', params: [{ from, to, data }] }) as Promise<Hex>; };
