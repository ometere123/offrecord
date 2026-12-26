# Gate 1: four small tests

Test code only. No design work, no money moved. Addresses and raw answers are never saved here.

| Check | Result so far | Evidence |
| --- | --- | --- |
| 1. Private NEAR quote, USDT on BNB Chain to a `u1` address | **Pass**, 26 December 2026 | Accepted with the partner key. NEAR's signature is valid, and `quote.ts` accepts the quote. Also accepted with `connectedWallets` set. |
| 2. Two-address check | **Pass**, 26 December 2026 | With no key: ordinary found, private gives 404. Seen by the owner in a browser, and again by a separate web reader on two pairs. With the key: both found on the first lookup, about 0.2 seconds after the quote came back, 6 out of 6. |
| 3. `mix-fetch` on a laptop and a phone | **Not proven yet** | The page loads the real Nym code under the PRD's policy. The line itself has not opened, because the build machine cannot make WebSocket connections. |
| 4. `u1` from ZODL and NoirWallet, and NoirWallet hands its address over | **Partly** | One `u1` passes `zaddr.ts` (Orchard only, no public part). Which wallet it came from is not recorded. The hand-over needs the real wallet. |

"Accepted" means NEAR agreed to the address. It does not prove that ZEC arrives. Only a paid run does.
Not measured: how soon a new quote can be found *without* the key.

## Found along the way

- **Nym saves keys in the browser.** `mix-fetch` 3.1.2 creates an IndexedDB store called `wasm-client-storage-smolmix-wasm` with three unencrypted keys in it. The PRD's "Nothing saved" test needs browser storage to be empty, so the tip and claim pages must delete it, and we must test that they do.
- **Nym's gateways can use ports other than 443.** The one we were given used 9001. Some office and hotel networks block that.
- **NoirWallet returns up to three addresses:** `shielded`, `transparent` and `bonsai`. We use `shielded` only, and `zaddr.ts` still has to accept it.

## Run it

`node gate1/status-timing.mjs <u1> <0x>` makes unfunded quotes and times NEAR's status page. It needs `ONECLICK_API_KEY`.

`cd gate1/page && npm install && npm start` serves the test page on this computer. "Our API through Nym" can only pass once the page is on a public address.
To include check 2, add two unfunded deposit addresses to the link: `#private=0x...&ordinary=0x...`. Browsers never send that part to a server.

`page/core/` is copied unchanged from the reference folder.
