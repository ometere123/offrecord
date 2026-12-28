# Gate 1: four small tests

Test code only. No design work, no money moved. Addresses and raw answers are never saved here.

| Check | Result so far | Evidence |
| --- | --- | --- |
| 1. Private NEAR quote, USDT on BNB Chain to a `u1` address | **Pass**, 26 December 2026 | Accepted with the partner key. NEAR's signature is valid, and `quote.ts` accepts the quote. Also accepted with `connectedWallets` set. |
| 2. Two-address check | **Pass**, 26 December 2026 | With no key: ordinary found, private gives 404. Seen by the owner in a browser, and again by a separate web reader on two pairs. With the key: both found on the first lookup, about 0.2 seconds after the quote came back, 6 out of 6. |
| 3. `mix-fetch` on a laptop and a phone | **Pass**, 26 December 2026 | Both devices opened a line, reached both BNB Chain servers and our test endpoint through Nym, and refused every direct call. See the runs below. |
| 4a. A `u1` from ZODL passes `zaddr.ts` | **Pass**, 26 December 2026 | The owner confirmed the address came from ZODL. It has an Orchard part and no public part. |
| 4b. NoirWallet hands its address to our page, and it passes `zaddr.ts` | **Pass**, 26 December 2026 | Real wallet, Chrome 159 on the owner's laptop. It handed over a shielded address with an Orchard part and no public part. |

**Check 3, run by the owner on their own devices, 26 December 2026**

| Device | Line opened | Through Nym | Direct calls | Left in storage |
| --- | --- | --- | --- | --- |
| iPhone, Chrome (Safari's engine), Wi-Fi, old rule | 68.7 s | Everything answered | **Not blocked.** Fixed since. | Nothing |
| iPhone, Chrome 159 (Safari's engine), Wi-Fi, new rule | 34.9 s, port 9001 | **Everything failed.** Four requests timed out at 24 seconds each, then `tunnel not ready: Failed { reason: ExitSilent }` | 3 refused, 0 answered, 0 unclear | Nothing |
| Laptop, Chrome 159, new rule | 12.9 s | Outside address, BNB Chain servers, test endpoint and two-address check all passed | 3 refused, 0 answered, 0 unclear | One key from the Phantom extension, none from us |
| Laptop, Chrome 159, new rule | 11.6 s | The same, all passed | 3 refused, 0 answered, 0 unclear | The same |
| **iPhone, Chrome 159 (Safari's engine), home Wi-Fi, 16:37 UTC, on the Next.js `/tip`** | Attempt 2, in 16.0 s. Our endpoint answered 12.7 s later | Both BNB Chain servers and our test endpoint answered | 3 refused by the leak guard, 3 refused by the browser policy | Nothing |

In the last run, attempt 1 failed after 23.8 seconds with `Failed to finish registration handshake: timed out`. The page dropped that line and opened a new one by itself, and the text already typed stayed. There were no other problems. This is the run that passed Gate 1.

One phone run cut short by switching apps and one offline run are not counted.

"Accepted" means NEAR agreed to the address. It does not prove that ZEC arrives. Only a paid run does.
Not measured: how soon a new quote can be found *without* the key.

## Found along the way

- **`wss:` in the policy lets Safari's engine go around Nym.** In `connect-src`, Safari's engine takes `wss:` to allow any `https:` address too. Chrome does not. The owner found it on an iPhone, and it was reproduced in WebKitGTK 2.52.6, where both BNB Chain servers answered a direct call. The page now uses `wss://*:9001`. WebKitGTK 2.52.6 and Chrome 159 then refuse direct `fetch`, `XMLHttpRequest`, `sendBeacon`, `EventSource` and `wss:` calls on the normal port. **Never add port 443, because that reopens the gap.** The PRD now says the same.
- **What the new rule still allows.** Safari's engine will still make a direct `https:` call to port 9001. None of our servers use that port, but the tip and claim pages need the PRD's leak guard as well as this rule.
- **The new rule costs no gateways today.** Nym listed 629 entry gateways on 26 December 2026. All 565 that a secure page can use are on port 9001. The other 64 offer no secure port (61) or no host name (3). If Nym ever picks one that our rule refuses, the page says so. `forceTls` tells Nym to skip gateways with no secure port.
- **Nym saves keys in the browser. Fixed on the test page.** `mix-fetch` 3.1.2 writes three keys to an IndexedDB store, unencrypted by default. The page now gives every connection a new random `clientId` and `storagePassphrase`, keeps neither, and deletes every `wasm-client-storage-*` database when the line closes and when the page loads. Checked here with the real Nym code: the keys were encrypted (AES-256-GCM), storage was empty after closing, and a database left by a crashed tab was deleted on the next page load. Nym's worker must be ended first, because it holds its database open. The tip and claim pages need the same code (`page/line.ts`, `page/storage.ts`).
- **A Nym line can open and then carry nothing.** Nym connects, but the exit it picked never answers. In the iPhone run, Nym itself only said so after about 100 seconds. The PRD's three attempts are now built, in the Next.js `/tip` (`src/net/line.ts`) and not in this test page. A line counts as open only once our own endpoint answers through it. If that takes over 30 seconds, or Nym says the line failed, the page drops it and starts a new one, without reloading and without losing what was typed.
- **How the retry works.** Nym's package keeps one worker and can set up a working line only once in it. A stand-in takes that worker's place, and a new real worker is swapped in behind it. Tested with a fake silent exit in WebKitGTK 2.52.6 and Chrome 159, inside Nym's real package. Nym's real worker code also ran three times in a row in fresh workers, but no Nym line can open where that was tested, so a swap after a *real* silent exit is still unproven. The passing iPhone run did swap after a real failure of another kind, a handshake that timed out.
- **Nym can't be told to avoid an exit.** Version 0.3.7 can only pin one exit, and does not say which one it used. Each attempt picks again from about 620, so the same one is unlikely but possible.
- **Browser extensions write to our storage too.** Phantom adds a `sessionStorage` key starting with `phantom.` to every site. We report it and never delete it.
- **What a crash leaves.** If the browser dies halfway, one encrypted database stays until the page is next opened. Its password is already gone, but its presence shows that someone used Nym on this site.
- **Port 9001 is unusual.** Some office and hotel networks may block it.
- **NoirWallet can return up to three addresses, according to its SDK:** `shielded`, `transparent` and `bonsai`. We use `shielded` only, and `zaddr.ts` still has to accept it.

## Run it

`node gate1/status-timing.mjs <u1> <0x>` makes unfunded quotes and times NEAR's status page. It needs `ONECLICK_API_KEY`.

`cd gate1/page && npm install && npm start` serves the test page on this computer. "Our test endpoint" can only answer once the page is on a public address.
To include check 2, add two unfunded deposit addresses to the link: `#private=0x...&ordinary=0x...`. Browsers never send that part to a server.

## The public test site

A Cloudflare Worker called `offrecord-gate1`, built from this folder. It holds no key and no wallet, its request logs are off, and every page asks search engines not to list it. `/tip` now checks its line against our own API at `/v1/health`. This Worker can be deleted, together with its build trigger, once that has worked over the real Nym network on a phone or a laptop.

`page/core/` is copied unchanged from the reference folder.
