// The leak guard for /tip and /claim. Loads before any other script. Every direct call from the page throws and is counted.
// Nym is not affected, because it runs in its own worker. The browser's policy in src/proxy.ts is the second lock.
(() => {
  let count = 0;
  const lock = (on, name, value) => Object.defineProperty(on, name, { value, writable: false, configurable: false, enumerable: true });
  const refuse = (how) => { count++; console.warn(`Leak guard: a direct ${how} call was refused.`); return new TypeError(`Leak guard: direct ${how} refused`); };
  const never = (how) => class { constructor() { throw refuse(how); } };
  for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel', 'WebTransport']) lock(window, name, undefined);
  for (const name of ['XMLHttpRequest', 'EventSource', 'WebSocket']) lock(window, name, never(name));
  lock(window, 'fetch', async () => { throw refuse('fetch'); });
  lock(Navigator.prototype, 'sendBeacon', () => { throw refuse('sendBeacon'); });
  lock(window, 'leakGuard', Object.freeze({ count: () => count, scriptsBefore: document.scripts.length - 1 }));
})();
