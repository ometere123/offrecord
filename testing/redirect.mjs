// Loaded into "next start" by the tests. The page host's own case list then asks the test's chain, and its clock can be shifted.
const to = process.env.TEST_CHAIN, shift = Number(process.env.TEST_CLOCK_SHIFT ?? 0), real = globalThis.fetch, now = Date.now;
if (to) globalThis.fetch = (url, init) => { const u = new URL(url?.url ?? url); return /bnbchain|publicnode/.test(u.hostname) ? real(`${to}/${encodeURIComponent(u.origin)}`, init) : real(url, init); };
if (shift) Date.now = () => now() + shift;
