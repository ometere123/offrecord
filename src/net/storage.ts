// Nym's code writes keys into IndexedDB. This removes them, then reports whatever the browser still holds for this site.
const PREFIX = 'wasm-client-storage-';
const within = <T>(work: Promise<T>, ms: number, otherwise: T) => Promise.race([work, new Promise<T>((yes) => setTimeout(() => yes(otherwise), ms))]);
const names = async () => (await indexedDB.databases()).map((d) => d.name ?? '');

/** Deletes every Nym database. Returns how many it removed and how many would not go. */
export async function wipe(): Promise<{ removed: number; stuck: number }> {
  const found = (await names()).filter((n) => n.startsWith(PREFIX));
  const done = await Promise.all(found.map((n) => within(new Promise<boolean>((yes) => { const r = indexedDB.deleteDatabase(n); r.onsuccess = () => yes(true); r.onerror = () => yes(false); }), 5000, false)));
  return { removed: done.filter(Boolean).length, stuck: done.filter((d) => !d).length };
}

/** Everything a page can see in its own storage. The random part of a Nym database name is left out.
 *  Browser extensions can write here too. Only keys that start with "phantom." are set apart, and they are never deleted. */
export async function leftovers(): Promise<{ left: string[]; phantom: string[] }> {
  const left: string[] = [], phantom: string[] = [];
  const look = async (what: string, list: () => Promise<string[]> | string[]) => { try { for (const n of await within(Promise.resolve(list()), 5000, ['(no answer)'])) (n.startsWith('phantom.') && /Storage$/.test(what) ? phantom : left).push(`${what}: ${n}`); } catch { left.push(`${what}: this browser would not say`); } };
  await look('database', async () => (await names()).map((n) => (n.startsWith(PREFIX) ? `${PREFIX}...` : n)));
  await look('localStorage', () => Object.keys(localStorage));
  await look('sessionStorage', () => Object.keys(sessionStorage));
  await look('cookie', () => document.cookie.split(';').map((c) => c.split('=')[0].trim()).filter(Boolean));
  await look('cache', () => ('caches' in window ? caches.keys() : []));
  await look('service worker', async () => ('serviceWorker' in navigator ? (await navigator.serviceWorker.getRegistrations()).map((r) => r.scope) : []));
  await look('private file', async () => { const out: string[] = []; if (navigator.storage?.getDirectory) for await (const n of ((await navigator.storage.getDirectory()) as unknown as { keys(): AsyncIterable<string> }).keys()) out.push(n); return out; });
  return { left, phantom };
}
