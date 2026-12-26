# Gate 1: four small tests

Test code only. No design work, no money moved. Addresses and raw answers are never saved here.

| Check | Result so far | Evidence |
| --- | --- | --- |
| 1. Private NEAR quote, USDT on BNB Chain to a `u1` address | **Pass**, 26 December 2026 | Accepted with the partner key. NEAR's signature is valid, and `quote.ts` accepts the quote. Also accepted with `connectedWallets` set. |
| 2. Two-address check | **Pass**, 26 December 2026 | With no key: ordinary found, private gives 404. Seen by the owner in a browser, and again by a separate web reader on two pairs. With the key: both found on the first lookup, about 0.2 seconds after the quote came back, 6 out of 6. |
| 3. `mix-fetch` on a laptop and a phone | **Not proven yet** | The page loads the real Nym code under the PRD's policy. The line itself has not opened, because the build machine cannot make WebSocket connections. |
| 4a. A `u1` from ZODL passes `zaddr.ts` | **Pass**, 26 December 2026 | The owner confirmed the address came from ZODL. It has an Orchard part and no public part. |
| 4b. NoirWallet hands its address to our page, and it passes `zaddr.ts` | **Not started** | The owner has not used NoirWallet yet. The button on the test page has only been tried against a stand-in. |

"Accepted" means NEAR agreed to the address. It does not prove that ZEC arrives. Only a paid run does.
Not measured: how soon a new quote can be found *without* the key.

## Found along the way

- **Nym saves keys in the browser. Fixed on the test page.** `mix-fetch` 3.1.2 writes three keys to an IndexedDB store, unencrypted by default. The page now gives every connection a new random `clientId` and `storagePassphrase`, keeps neither, and deletes every `wasm-client-storage-*` database when the line closes and when the page loads. Checked here with the real Nym code: the keys were encrypted (AES-256-GCM), storage was empty after closing, and a database left by a crashed tab was deleted on the next page load. Nym's worker must be ended first, because it holds its database open. The tip and claim pages need the same code (`page/line.ts`, `page/storage.ts`).
- **What a crash leaves.** If the browser dies halfway, one encrypted database stays until the page is next opened. Its password is already gone, but its presence shows that someone used Nym on this site.
- **Nym's gateways can use ports other than 443.** The one we were given used 9001. Some office and hotel networks block that.
- **NoirWallet can return up to three addresses, according to its SDK:** `shielded`, `transparent` and `bonsai`. We use `shielded` only, and `zaddr.ts` still has to accept it.

## Run it

`node gate1/status-timing.mjs <u1> <0x>` makes unfunded quotes and times NEAR's status page. It needs `ONECLICK_API_KEY`.

`cd gate1/page && npm install && npm start` serves the test page on this computer. "Our test endpoint" can only answer once the page is on a public address.
To include check 2, add two unfunded deposit addresses to the link: `#private=0x...&ordinary=0x...`. Browsers never send that part to a server.

## The public test site

A Cloudflare Worker called `offrecord-gate1`, built from this folder. It holds no key and no wallet, its request logs are off, and every page asks search engines not to list it. **Delete it when Gate 1 is finished**, together with its build trigger.

`page/core/` is copied unchanged from the reference folder.
