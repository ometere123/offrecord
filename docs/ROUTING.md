# Routing report

<!-- Written by scripts/documents.ts from the saved files. Change those, not this. -->
Everything a tipster’s page sends, the way it goes, and why. Nothing here is a promise about any network we don’t run.

## Through Nym

| What the page does | To | What that server learns |
| --- | --- | --- |
| Prove that a new line works | offrecord-api.delealufejoel.workers.dev | Someone asked if our API is up |
| Show my outside address, once, right after the line opens | api.ipify.org | Nothing else |
| Open a practice case, testnet only | offrecord-api.delealufejoel.workers.dev | Someone is trying the practice line |
| Read the case and the company’s key, from two servers | bsc-testnet-dataseed.bnbchain.org, bsc-testnet-rpc.publicnode.com, bsc-dataseed.bnbchain.org, bsc-rpc.publicnode.com | Someone, somewhere, read a public case |
| Send a sealed tip | offrecord-api.delealufejoel.workers.dev | 2,048 sealed bytes |
| Check a code, from two servers | bsc-testnet-dataseed.bnbchain.org, bsc-testnet-rpc.publicnode.com, bsc-dataseed.bnbchain.org, bsc-rpc.publicnode.com | Someone looked up one tip |
| Get a quote | offrecord-api.delealufejoel.workers.dev | A new ZEC address, not who owns it |
| Check that the route is private | 1click.chaindefuser.com | Interest in one deposit address |
| Send a signed claim | offrecord-api.delealufejoel.workers.dev | A signed claim, public anyway |
| Follow the payout | offrecord-api.delealufejoel.workers.dev | Interest in one payout |
| Ask for gas after a refund | offrecord-api.delealufejoel.workers.dev | One payout was retried |
| Send refunded USDT to a new quote | bsc-testnet-dataseed.bnbchain.org, bsc-testnet-rpc.publicnode.com, bsc-dataseed.bnbchain.org, bsc-rpc.publicnode.com | One payout was retried, public anyway |

## Direct connections that remain

The page load is one of them. It happens before any private line exists, so the page warns about it.

| What happens | To | Why |
| --- | --- | --- |
| Load the page itself | Vercel, our page host | A browser must fetch the page before Nym can run. Vercel sees the visitor’s internet address and that this page was opened, before any private line exists. |
| Get Nym’s list of servers | validator.nymtech.net | Nym’s code needs the list before it can connect. |
| Connect to a Nym gateway | wss, port 9001 only | This is the way into the mixnet. |
| Everything on the company desk | Two BNB Chain servers and the company’s wallet | The company is public. |
| The live checks on Trace | Two BNB Chain servers and NEAR’s public status page | Trace shows public facts to anyone. No tipster needs it. |

## Blocked attempts

In a real browser, both `/tip` and `/claim` refuse a direct `fetch`, `XMLHttpRequest`, beacon, image, `EventSource`, `WebSocket`, iframe, script, style sheet, form and WebRTC. The test is in `test/tip.ts`. Safari’s engine will still make a direct `https:` call to port 9001 if a script asks for one, and none of our servers use that port. The leak guard refuses it before the browser is asked.

## Runs over the real Nym network

The practice line on the live site, from start to finish, over the real Nym network. The owner ran it by hand on their own devices. A time that nobody measured is not shown.

| Device | Date | Line opened after | Result |
| --- | --- | --- | --- |
| iPhone, Chrome (Safari's engine), home Wi-Fi | 26 December 2026 | 45 s on /tip. Not timed on /claim | Passed. Sealed tip, approval, claim with the code, and the locked part opened. It ended with “Simulated” and “Nothing was saved here.” |
| Laptop, Chrome | 26 December 2026 | Not timed | Passed |

Before the site was finished, only the line itself was tested, on a test page. This was Gate 1, 26 December 2026, on the owner’s own devices. The runs that failed are here too.

| Device | Line opened after | Through Nym | Direct calls |
| --- | --- | --- | --- |
| iPhone, Chrome (Safari's engine), Wi-Fi, first rule | 68.7 s | Everything answered | Not blocked. This run found the gap, and it was closed the same day. |
| iPhone, Chrome 159 (Safari's engine), Wi-Fi | 34.9 s | Nothing answered. Nym's exit went silent. | 3 refused |
| Laptop, Chrome 159 | 12.9 s | Everything answered | 3 refused |
| Laptop, Chrome 159 | 11.6 s | Everything answered | 3 refused |
| iPhone, Chrome 159 (Safari's engine), home Wi-Fi, on /tip | 16.0 s, on the second attempt | Everything answered | 3 refused by the guard, 3 by the browser |

## Speed, with Nym and without

On the test network a quote is simulated, so NEAR’s own time is not in “Get a quote”. Each flow uses its first attempt per journey. Missing attempts count as failures. Times show the median and worst successful attempt.

**Not measured yet.** `npm run report` measures four flows, at least 10 times each, over the real Nym network. The computer that builds this site can’t reach Nym, so these runs wait for the owner’s own laptop. No number is shown before that.
