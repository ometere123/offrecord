// Opens and closes one Nym line. Watches the code Nym runs in a worker, so the page can name the gateway's port and really stop it.
import { wipe } from './storage.ts';
type Mix = typeof import('@nymproject/mix-fetch');
let worker: Worker | undefined, mix: Mix | undefined;
export const PORT = '9001'; // The only port the page's policy lets Nym use. Keep it equal to connect-src in public/_headers.
export const sockets: { port: string; secure: boolean; open: boolean }[] = [];

// Runs inside Nym's worker, ahead of Nym's own code. Reports each socket's port, whether it is secure and whether it opened. It reports before
// the socket is made, so a gateway that the page's policy refuses is still named.
const watch = `{const Real=self.WebSocket;let n=0;self.WebSocket=class extends Real{constructor(...a){const id=n++,u=new URL(a[0]),secure=u.protocol==='wss:';self.postMessage({gate1:id,port:u.port||(secure?'443':'80'),secure});super(...a);this.addEventListener('open',()=>self.postMessage({gate1:id,open:true}));}};}\n`;
const RealWorker = window.Worker, realURL = URL.createObjectURL.bind(URL);
URL.createObjectURL = (thing: Blob | MediaSource) => realURL(thing instanceof Blob && thing.type === 'application/javascript' ? new Blob([watch, thing], { type: thing.type }) : thing);
window.Worker = class extends RealWorker {
  constructor(url: string | URL, options?: WorkerOptions) { super(url, options); worker = this; this.addEventListener('message', ({ data }) => { if (typeof data?.gate1 !== 'number') return; if (data.port) sockets[data.gate1] = { port: String(data.port), secure: data.secure === true, open: false }; if (data.open) sockets[data.gate1].open = true; }); }
};

const random = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
export const load = async (): Promise<Mix> => (mix ??= await import('@nymproject/mix-fetch'));
/** forceTls: a secure page can only use gateways that offer a secure connection.
 *  A new name and a new password every time. Neither is kept, shown or logged, so what Nym writes cannot be read again. */
export const open = async () => (await load()).setupMixTunnel({ forceTls: true, clientId: random(16), storagePassphrase: random(32) });
/** Asks Nym to stop, ends its worker so it lets go of its database, then deletes the database. */
export async function close() {
  if (worker && mix) await Promise.race([mix.disconnectMixTunnel().catch(() => {}), new Promise((yes) => setTimeout(yes, 5000))]);
  worker?.terminate(); worker = undefined; return wipe();
}
// If the page is closed or left halfway, do what the browser still allows. The next page load finishes the job.
addEventListener('pagehide', () => { worker?.terminate(); worker = undefined; void wipe(); });
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
