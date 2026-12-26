// Stands in for the code inside Nym's worker, in tests only. It speaks the same message format, can be set up only once, and keeps its database open, like the real one.
// Every request goes to the test itself, which plays BNB Chain, our API and NEAR. "plan" says how well this line behaves.
(() => {
  let used = false, state = { state: 'connecting' }, plan = {}, asks = 0, db; const channel = new BroadcastChannel('offrecord-test'), waiting = new Map(), pause = (ms) => new Promise((yes) => setTimeout(yes, ms));
  channel.onmessage = ({ data }) => { waiting.get(data.answer)?.(data); waiting.delete(data.answer); };
  const tell = (what) => new Promise((yes) => { const id = crypto.randomUUID(); waiting.set(id, yes); channel.postMessage({ id, ...what }); });
  const die = () => { state = { state: 'failed', reason: { kind: 'exit_silent' } }; };
  const api = {
    async setupMixTunnel(o) {
      if (used) throw new Error('tunnel already initialised; setupMixTunnel can only be called once per WASM module instance'); used = true;
      plan = (await tell({ opening: { name: o.clientId, password: o.storagePassphrase, secure: o.forceTls } })).plan;
      await new Promise((yes) => { const r = indexedDB.open('wasm-client-storage-' + o.clientId); r.onupgradeneeded = () => r.result.createObjectStore('keys'); r.onsuccess = () => { db = r.result; yes(); }; });
      await pause(150); if (plan.setup) throw new Error(plan.setup); state = { state: 'ready' }; if (plan.dieAfter) setTimeout(die, plan.dieAfter);
    },
    getTunnelState: async () => state, disconnectMixTunnel: async () => { state = { state: 'shutdown' }; },
    async mixFetch(url, init) {
      if (state.state !== 'ready') throw new Error('tunnel not ready: Failed { reason: ExitSilent }'); const n = asks++;
      if (plan.silent || (plan.silentAfter !== undefined && n >= plan.silentAfter)) { await pause(24000); throw new Error('operation timed out'); }
      const a = await tell({ url: String(url), init: { method: init?.method, body: typeof init?.body === 'string' ? init.body : init?.body ? new TextDecoder().decode(init.body) : undefined } });
      if (a.lost) { die(); await pause(24000); throw new Error('operation timed out'); }
      return { status: a.status, statusText: '', headers: [['content-type', 'application/json']], body: new TextEncoder().encode(a.body) };
    },
  };
  self.addEventListener('message', async ({ data }) => {
    if (!data?.id) return;
    try { const value = data.type === 'APPLY' ? await api[data.path[0]](...data.argumentList.map((a) => a.value)) : undefined; self.postMessage({ id: data.id, type: 'RAW', value }); }
    catch (e) { self.postMessage({ id: data.id, type: 'HANDLER', name: 'throw', value: { isError: true, value: { message: e.message, name: e.name, stack: '' } } }); }
  });
  self.postMessage({ kind: 'Loaded', args: { loaded: true } });
})();
