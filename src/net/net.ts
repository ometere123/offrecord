// The only doorway. Every request from /tip and /claim goes through net(), over Nym, or it does not happen. No other file in the browser may call the network
// for a tipster. A test fails if one does. There is no direct connection to fall back to.
// It keeps one Nym line open, and replaces it with a fresh one when it goes quiet, without reloading the page.
// Browser only. Import it after the visitor presses the button, never from code that runs on our host.
import { API_ORIGIN, BLOCKED, ECHO_ORIGIN } from '../settings';
import { mayReach, type Flow } from './flows';
import { wipe } from './storage';
type Mix = typeof import('@nymproject/mix-fetch');
export const PORT = '9001'; // The only port the page's policy lets Nym use. Keep it equal to connect-src in src/proxy.ts.
const DIRECTORY = 'https://validator.nymtech.net'; // Nym's own list of servers, the one address its code may call directly.
/** Our API answers here when the line really works. */
export const PROOF = `${API_ORIGIN}/v1/health`;
export const ATTEMPTS = 3;
const CONNECT_MS = 90_000, PROVE_MS = 30_000, ASK_AGAIN_MS = 10_000;

const sleep = (ms: number) => new Promise<void>((yes) => setTimeout(yes, ms));
const after = (ms: number, why: string) => new Promise<never>((_, no) => setTimeout(() => no(new Error(why)), ms));
const secs = (from: number) => `${((performance.now() - from) / 1000).toFixed(1)} seconds`;
/** Error text is shown, so take out anything that could be an address first. */
export const tidy = (e: unknown) => String((e as Error)?.message ?? e).replace(/0x[0-9a-fA-F]{6,}/g, '0x...').replace(/\b[ut]u?1[a-zA-Z0-9]{20,}/g, '(address)').replace(/\b\d+\.\d+\.\d+\.\d+\b/g, 'x.x.x.x').slice(0, 300);

// Runs inside Nym's worker, ahead of Nym's own code. It reports each socket's port, whether it is secure and whether it opened, before the socket is
// made, so a gateway that our policy refuses is still named. It also stops direct calls to anywhere but Nym's directory. Safari's engine needs that,
// because our policy alone would let it call any https address on port 9001.
const watch = `{const RealSocket=self.WebSocket,realFetch=self.fetch.bind(self);let n=0;
self.WebSocket=class extends RealSocket{constructor(...a){const id=n++,u=new URL(a[0]),secure=u.protocol==='wss:';self.postMessage({line:id,port:u.port||(secure?'443':'80'),secure});super(...a);this.addEventListener('open',()=>self.postMessage({line:id,open:true}));}};
self.fetch=async(to,init)=>{const u=new URL(to?.url??to);if(!['data:','blob:'].includes(u.protocol)&&u.origin!=='${DIRECTORY}')throw new TypeError('Leak guard: direct fetch refused');return realFetch(to,init);};}\n`;
const RealWorker = window.Worker, realURL = URL.createObjectURL.bind(URL);
URL.createObjectURL = (thing: Blob | MediaSource) => realURL(thing instanceof Blob && thing.type === 'application/javascript' ? new Blob([watch, thing], { type: thing.type }) : thing);

type Socket = { port: string; secure: boolean; open: boolean };
/** Nym's package makes one worker, keeps it for good, and can set it up only once. This stands in for that worker. The package keeps talking
 *  to the stand-in, while renew() swaps in a new real worker behind it. The package only uses postMessage and the message event.
 *  Never give this class a method called start: the package calls start() on its worker before every message. */
class StandIn extends EventTarget {
  #real?: Worker; loaded: Promise<void> = Promise.resolve(); sockets: Socket[] = [];
  constructor(readonly url: string | URL, readonly options?: WorkerOptions) { super(); standIn = this; this.renew(); }
  renew() {
    this.terminate(); const sockets: Socket[] = (this.sockets = []), real = (this.#real = new RealWorker(this.url, this.options));
    this.loaded = new Promise((yes, no) => {
      real.addEventListener('error', (e) => no(new Error(e.message || "Nym's code stopped")));
      real.addEventListener('message', ({ data }) => {
        if (typeof data?.line === 'number') { if (data.port) sockets[data.line] = { port: String(data.port), secure: data.secure === true, open: false }; if (data.open) sockets[data.line].open = true; return; }
        if (data?.kind === 'Loaded') yes();
        this.dispatchEvent(new MessageEvent('message', { data }));
      });
    });
    this.loaded.catch(() => {});
  }
  postMessage(message: unknown, transfer: Transferable[] = []) { this.#real?.postMessage(message, transfer); }
  terminate() { this.#real?.terminate(); this.#real = undefined; }
}
let standIn: StandIn | undefined, mix: Mix | undefined;
window.Worker = StandIn as unknown as typeof Worker;

const random = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
const load = async (): Promise<Mix> => (mix ??= await import('@nymproject/mix-fetch'));

const allowed = (s: Socket) => s.secure && s.port === PORT;
function whyNoLine(e: unknown) {
  const sockets = standIn?.sockets ?? [], wrong = sockets.find((s) => !allowed(s));
  const why = !sockets.length ? "Nym's directory gave no gateway, or could not be reached." : sockets.some((s) => s.open) ? "Nym's gateway answered, but the line did not finish opening."
    : wrong ? `Nym picked a gateway on port ${wrong.port}${wrong.secure ? '' : ' without encryption'}. This page only allows secure connections on port ${PORT}, so the browser refused it. That is our rule, not your network.`
    : BLOCKED;
  return `${why} Nym said: ${tidy(e).replace(/[.\s]+$/, '')}.`;
}

export type Attempt = { n: number; text: string; open: boolean };
export const attempts: Attempt[] = [];
let changed = () => {};
export const onChange = (f: () => void) => { changed = f; };
class LineLost extends Error {}
/** There is no line, so nothing was sent. */
export class NoLine extends Error {}
/** Something that changes the world was sent, and no answer came back. Look before sending it again. */
export class Unsure extends Error {}

/** Empty while the line is up. Otherwise, why Nym says it is down. */
async function down(): Promise<string> {
  const s = await Promise.race([mix!.getTunnelState().catch(() => undefined), sleep(3000)]);
  if (s?.state === 'failed') return s.reason.kind === 'exit_silent' ? 'Nym says its exit went silent' : `Nym says the line failed (${s.reason.kind})`;
  return s?.state === 'shutdown' || s?.state === 'shutting_down' ? 'Nym shut the line down' : '';
}
const untilLost = (stop: AbortSignal) => new Promise<never>((_, no) => { const t = setInterval(async () => { const why = await down(); if (why && !stop.aborted) no(new LineLost(why)); }, 1000); stop.addEventListener('abort', () => clearInterval(t)); });
const get = async (flow: Flow, url: string, init: RequestInit) => { mayReach(flow, url); const r = await mix!.mixFetch(url, init); return { status: r.status, body: await r.text() }; };

/** The line counts as open only after our own API answers through it. A first request can time out on a good line, so this asks again every 10 seconds without waiting. */
async function prove() {
  const stop = new AbortController();
  const answered = new Promise<void>((yes) => { const ask = () => get('health', PROOF, { signal: stop.signal }).then((r) => { if (r.status === 200 && r.body.includes('"offrecord-api"')) yes(); }, () => {}); void ask(); const t = setInterval(ask, ASK_AGAIN_MS); stop.signal.addEventListener('abort', () => clearInterval(t)); });
  try { await Promise.race([answered, untilLost(stop.signal), after(PROVE_MS, `our API did not answer within ${PROVE_MS / 1000} seconds`)]); } finally { stop.abort(); }
}
/** Ends the worker first, so it lets go of its database, then deletes the database. */
async function drop() { standIn?.terminate(); const w = await wipe(); return w.stuck ? 'Its database would NOT go.' : ''; }
/** forceTls: a secure page can only use gateways that offer a secure connection.
 *  A new name and password every time. Neither is kept, shown or logged, so what Nym writes cannot be read again. */
async function begin() {
  const m = await load();
  if (standIn) standIn.renew(); else { void m.getTunnelState().catch(() => {}); while (!standIn) await sleep(20); }
  await standIn!.loaded; await m.setupMixTunnel({ forceTls: true, clientId: random(16), storagePassphrase: random(32) });
}
let up = false, lineNumber = 0, mending: Promise<boolean> | undefined;
export const isOpen = () => up;
/** Three attempts, each on a fresh route. False when none worked. */
async function connect(): Promise<boolean> {
  up = false; lineNumber++; attempts.length = 0;
  while (attempts.length < ATTEMPTS) {
    const a: Attempt = { n: attempts.length + 1, text: 'connecting', open: false }, from = performance.now(); let joined = 0; attempts.push(a); changed();
    try {
      await Promise.race([begin(), after(CONNECT_MS, `no connection in ${CONNECT_MS / 1000} seconds`)]);
      const how = `connected in ${secs(from)}`; joined = performance.now(); a.text = `${how}, waiting for our API`; changed();
      try { await prove(); } catch (e) { a.text = `${how}, dropped ${secs(joined)} later: ${tidy(e)}.`; throw e; }
      a.text = `${how}, and our API answered ${secs(joined)} later`; a.open = up = true; changed(); return true;
    } catch (e) { if (!joined) a.text = `no line after ${secs(from)}. ${whyNoLine(e)}`; const stuck = await drop(); if (stuck) a.text += ` ${stuck}`; changed(); }
  }
  return false;
}
/** Opens a line, or joins the opening that is already going on. */
export const openLine = (): Promise<boolean> => (up ? Promise.resolve(true) : (mending ??= connect().finally(() => { mending = undefined; })));
/** Several requests can notice a dead line at once. Only the first one replaces it. */
async function replace(dead: number): Promise<boolean> { if (dead === lineNumber && up) { up = false; await drop(); } return openLine(); }

/** One request through the line, to a host that its flow allows.
 *  Reading: if the line has died, opens a new one and asks again.
 *  Writing: is sent once. If no answer comes back it throws Unsure, and the caller has to look whether it landed. */
export async function net(flow: Flow, url: string, init: { method?: string; body?: string } = {}, ms = 60_000): Promise<{ status: number; body: string }> {
  const rule = mayReach(flow, url), from = performance.now(), timed = (how = '') => void performance.measure(`offrecord:${flow}${how}`, { start: from }); // Kept in this tab's memory only. "npm run report" reads it.
  if (!up) { if (!mending) throw new NoLine('no private line is open'); if (!(await openLine())) throw new NoLine('the private line did not come back'); }
  for (let again = 0; ; again++) {
    const mine = lineNumber, stop = new AbortController();
    try { const r = await Promise.race([get(flow, url, { method: init.method ?? 'GET', ...(init.body ? { body: init.body, headers: { 'content-type': 'application/json' } } : {}), signal: stop.signal }), untilLost(stop.signal), after(ms, `no answer in ${ms / 1000} seconds`)]); timed(); return r; }
    catch (e) {
      stop.abort(); if (rule.writes) { timed(':failed'); throw new Unsure(tidy(e)); }
      let lost = e instanceof LineLost || mine !== lineNumber; if (!lost) try { await prove(); } catch { lost = true; }
      if (!lost || again >= 2) { timed(':failed'); throw e; }
      if (!(await replace(mine))) throw new NoLine('the private line was lost, and three new attempts failed');
    } finally { stop.abort(); }
  }
}
/** What an outside service sees while the line is open: the address of Nym's exit, not the visitor's. Empty when it does not answer. */
export const outsideAddress = async () => { try { const r = await net('address', ECHO_ORIGIN, {}, 30_000); return r.status === 200 && /^[\d.]{7,15}$/.test(r.body) ? r.body : ''; } catch { return ''; } };

/** Asks Nym to stop if the line is up, then ends its worker and deletes its database. */
export async function closeLine() { const was = up; up = false; if (was) await Promise.race([mix!.disconnectMixTunnel().catch(() => {}), sleep(5000)]); standIn?.terminate(); return wipe(); }
// If the page is closed or left halfway, do what the browser still allows. The next page load finishes the job.
addEventListener('pagehide', () => { up = false; standIn?.terminate(); void wipe(); });
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
