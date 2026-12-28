# Evidence

<!-- Written by scripts/documents.ts from the saved files. Change those, not this. -->
Transaction links, amounts and dates. No tips, codes, keys, signatures or tipsters’ addresses are ever saved here.

## Payouts with real money, on BNB Chain

| Payout | Amount | Transactions | Date |
| --- | --- | --- | --- |
| Case 1, the ordinary way | Waiting for the first real payout |  |  |
| Case 2, through Offrecord | Waiting for the first real payout |  |  |

## Contracts, on BNB Chain testnet

| Contract | Address | Source code |
| --- | --- | --- |
| Offrecord | [0x1f118af88cfd3038ee8d3c2c78508de95d3cb511](https://testnet.bscscan.com/address/0x1f118af88cfd3038ee8d3c2c78508de95d3cb511) | [Verified on Sourcify](https://repo.sourcify.dev/97/0x1f118af88cfd3038ee8d3c2c78508de95d3cb511) |
| Practice USDT | [0x75a1002240ef93975eda240988019f08c3bdce7a](https://testnet.bscscan.com/address/0x75a1002240ef93975eda240988019f08c3bdce7a) | [Verified on Sourcify](https://repo.sourcify.dev/97/0x75a1002240ef93975eda240988019f08c3bdce7a) |

## Cases on the test network

| Case | Reward | What it is for | Transactions |
| --- | --- | --- | --- |
| 2 | 25 Practice USDT | Listed on Send a tip. Northgate Rail is an invented company. | [Case opened, reward locked](https://testnet.bscscan.com/tx/0xe128d4fe8f398d3148ed743717fd62c4e9732840ac81c5331bb4b0e960b77664) |
| 3 | 40 Practice USDT | Listed on Send a tip. Lumen Foods is an invented company. | [Case opened, reward locked](https://testnet.bscscan.com/tx/0x9fcf2ae89208e6b113374504dd4ea05534ae20f781079873ae13204d94c4836f) |
| 4 | 5 Practice USDT | Kept for the Trace page: open, with one sealed tip. | [Case opened, reward locked](https://testnet.bscscan.com/tx/0x2d3a313a7228eeda217825e0668abc1c9d82c4cd85b94198c549c9430d2d7380), [Sealed tip posted](https://testnet.bscscan.com/tx/0xae13149b2d9d51e3f88a5e0bd9bf6b61561737e4e095e35efa4af54fe07f367a) |
| 5 | 5 Practice USDT | Kept for the Trace page: one approved tip that nobody has claimed. | [Case opened, reward locked](https://testnet.bscscan.com/tx/0xa0edff3b8dfb6ed062402218577489a82ba8c45ab37f9d6c49e5ce5dd678c22d), [Sealed tip posted](https://testnet.bscscan.com/tx/0x50b3228c5342435d3f7234289c85cf1d28897c996da67263bfaf7f57f436fd01), [Tip approved](https://testnet.bscscan.com/tx/0xd062a99076c4a9b138894bdd04590c8822bb55a9d12821977cc05d9c017a3104) |
| 6 | 5 Practice USDT | Kept for the Trace page: paid. | [Case opened, reward locked](https://testnet.bscscan.com/tx/0x2895d4862e1274ba0a73295cbb51bd37b050f0c21294c7c237821fb1279043d1), [Sealed tip posted](https://testnet.bscscan.com/tx/0x7f2a42932c8a7cad9bd55762a7728692103eae88e184ed235dc139086363c37e), [Tip approved](https://testnet.bscscan.com/tx/0xa357df91c89e0f0084c1ba3f3478664b50321f4e205d84dd036f68a389285a48), [Reward released](https://testnet.bscscan.com/tx/0xc1514e922c6e389bf9ecb329bc0a32e36a0cf27fee3e33af4fe8536c22701967) |

## Try to steal it

Six attacks on the contract above, as free test calls, on 26 December 2026. The Trace page runs them again in your browser.

| Attack | The answer |
| --- | --- |
| redirect | `BadSignature` |
| early | `NotApproved` |
| twice | `NotApproved` |
| stranger | `NotCompany` |
| back | `TooEarly` |
| copy | `The copy does not open` |

## Two swaps that NEAR was asked about

Both quotes are real, and neither was ever paid. Asked without a key on 26 December 2026.

| Swap | NEAR’s public page |
| --- | --- |
| Ordinary | Found, `PENDING_DEPOSIT` |
| Private | Not found |

## Tests

116 passed and 0 failed on 28 December 2026, in Chromium 158.0.8127.0 (alternate headless binary) and WebKit 26.6. Tested revision 2572ca58aa9359b77f50fe656dc7cdf46ff100dd

**Claim, webkit**
- pays once on a double click, says "Swapped" only with proof, and finds it all again after a reload
- stops when our own server changes the ZEC address, the refund address, the amount or the address to pay
- stops when NEAR’s public page can find the payout, and asks when it finds neither
- says "Still checking" until there is a real answer, and never sends a second claim
- a refund comes back a little smaller: it says what NEAR kept, and swaps exactly what is there, with the code alone
- dust from a stranger is never taken for a refund, by the page or by our server
- dust on top of a refund: the quote is for exactly what is there, and never for more than the reward
- stops when our server asks NEAR for another amount than the page sees, or when less is there than the quote needs
- one BNB Chain server behind: it waits for both, before the quote, before sending and after sending
- two refunds in a row: the second is swapped again too, and the page adds up what NEAR kept
- a claim sent outside our API, and /claim first opened three hours later: it finds the payout, shows the refund and swaps it again
- never lets real money go to the two addresses that nobody owns
- says "Unclear" when a server is old, on the wrong network, or gives another answer

**Claim, chromium**
- pays once on a double click, says "Swapped" only with proof, and finds it all again after a reload
- stops when our own server changes the ZEC address, the refund address, the amount or the address to pay
- stops when NEAR’s public page can find the payout, and asks when it finds neither
- says "Still checking" until there is a real answer, and never sends a second claim
- a refund comes back a little smaller: it says what NEAR kept, and swaps exactly what is there, with the code alone
- dust from a stranger is never taken for a refund, by the page or by our server
- dust on top of a refund: the quote is for exactly what is there, and never for more than the reward
- stops when our server asks NEAR for another amount than the page sees, or when less is there than the quote needs
- one BNB Chain server behind: it waits for both, before the quote, before sending and after sending
- two refunds in a row: the second is swapped again too, and the page adds up what NEAR kept
- a claim sent outside our API, and /claim first opened three hours later: it finds the payout, shows the refund and swaps it again
- never lets real money go to the two addresses that nobody owns
- says "Unclear" when a server is old, on the wrong network, or gives another answer

**callback code**
- survives a round trip, sloppy typing, and catches mistakes

**sealed tip**
- is always 2,048 bytes and opens only for the company
- does not open if anyone copies it to another key, case, lock, contract or chain
- stamp works
- matches the published test vector

**Offrecord**
- whole story: lock, sealed tip, approve, claim from the code alone, locked part opens after payment
- refuses every way to take or redirect the money
- a claim that fails can show the locked part early, but the company still cannot back out
- a copied tip under a thief key does not open, and a key works once
- gives the reward back only when it should, and only to the company
- checks inputs
- money in always equals money owed, over random play

**The company desk**
- chromium: a company opens a case, reads the tips, ignores a copied one, approves, and sees the locked part after the claim
- webkit: a company opens a case, reads the tips, ignores a copied one, approves, and sees the locked part after the claim
- chromium, 360 pixels: with no wallet, the sample can be followed by keyboard to the opened locked part, and nothing is sent or saved
- chromium, 1280 pixels: with no wallet, the sample can be followed by keyboard to the opened locked part, and nothing is sent or saved
- webkit, 360 pixels: with no wallet, the sample can be followed by keyboard to the opened locked part, and nothing is sent or saved
- webkit, 1280 pixels: with no wallet, the sample can be followed by keyboard to the opened locked part, and nothing is sent or saved

**Routing report**
- shows no latency when every attempt failed
- needs ten successes in each arm for every flow
- counts failed or missing first attempts and ignores repeated polling
- keeps full IPs and unexpected echo responses out of the report

**Public pages, chromium**
- all six attacks fail, with the contract’s own word, and NEAR’s two answers are shown as they are
- "Try all six" asks one after another and shows each real answer as it comes, and the six buttons still work alone
- home asks who you are with three plain links, and calls nothing after it has loaded
- with NEAR and both chain servers down, Trace shows the saved answers and says from when
- every page fits a 360 pixel phone, has one main heading, and no link leads nowhere
- every button and link can be reached by keyboard, and shows where you are
- with reduced motion nothing moves, and the menu opens without JavaScript

**Public pages, webkit**
- all six attacks fail, with the contract’s own word, and NEAR’s two answers are shown as they are
- "Try all six" asks one after another and shows each real answer as it comes, and the six buttons still work alone
- home asks who you are with three plain links, and calls nothing after it has loaded
- with NEAR and both chain servers down, Trace shows the saved answers and says from when
- every page fits a 360 pixel phone, has one main heading, and no link leads nowhere
- every button and link can be reached by keyboard, and shows where you are
- with reduced motion nothing moves, and the menu opens without JavaScript

**Zcash address**
- takes private addresses and explains every refusal

**NEAR quote**
- accepts a good quote and agrees with the official library
- refuses a server that changes anything, signed or not

**The practice line**
- chromium: practice line from start to finish, then a claim from a clean browser with the code alone
- webkit: practice line from start to finish, then a claim from a clean browser with the code alone

**The script for the real runs**
- sends nothing without the owner’s exact words, and puts up a contract that both servers confirm
- refuses to put up a contract that differs from the one on the test network by a single byte
- calls the source verified only when Sourcify itself shows an exact match
- R1: posts the tip, waits for the owner’s approval, pays the plain wallet, and deletes the code
- R2: only watches, and saves a payout when NEAR says SUCCESS
- R3: the owner’s laptop signs offline, our API and only our API refuses to send it, the payout is saved long before the half hour, and the refund is seen
- R3: if NEAR never says REFUNDED, it stops after three hours, changes nothing and sends nothing more
- R3: refuses another person’s signature, another address, an old quote and an API that is not watching

**The API**
- 20 tips at once all land, with no transaction number or stamp used twice
- all 20 still land when the BNB Chain servers both refuse some of them
- a tip sent twice, one after the other or at the same moment, lands once
- refuses a wrong stamp, a wrong size and a stamp made for another case
- gives the same plain answer for an unknown tip and a wrong signature, and refuses old requests
- before a claim, a payout is "checking", never paid or failed
- stops at the daily limit and says so, and the practice line has its own
- keeps no tip, code, signature or Zcash address

**A payout that our API did not send**
- is found by someone who first asks three hours later, although no server can search that far back any more
- is found even if the only server that searches events was refusing them for the first 50 minutes
- stays "checking" if no server would search at all, and later payouts are found again
- replaces our own transaction when someone’s copy of the claim was first
- believes a search only when the receipt shows the contract’s own event
- still refuses to send a claim itself that pays an address our API did not get from NEAR for this tip

**The doorway**
- no other file that a tipster’s page can load calls the network
- in the whole site, nothing else calls the network but the two public pages’ own file, our API and the case list
- every flow refuses a host that is not on its list, plain http, another port and a look-alike
- the desk’s sample can’t sign, send or save: it loads nothing but React and the invented case
- the strict policy never lets a page call its own site, our API or a normal port, and never allows inline code

**What the pages may say**
- "Released", "Swapped" and "Refunded" need proof, and silence is "Still checking"
- no page or document promises too much, and nobody is called by an old name
- real money may never go to the two addresses that nobody owns
- the documents match the saved files and the site

**Send a tip, chromium**
- with Nym switched off, nothing reaches any server, and what was typed stays
- what is typed before the page has finished loading is kept
- two different inbox keys stop the tip
- a double click sends one tip
- a line that is lost while sending does not lose or repeat the tip
- a tip that never landed says so, and goes again with the same code
- when the relay is resting, it says so and gives the values to post directly
- /tip refuses fetch, beacon, image, WebSocket, iframe, WebRTC and more, and leaves nothing in storage
- /claim refuses fetch, beacon, image, WebSocket, iframe, WebRTC and more, and leaves nothing in storage

**Send a tip, webkit**
- with Nym switched off, nothing reaches any server, and what was typed stays
- what is typed before the page has finished loading is kept
- two different inbox keys stop the tip
- a double click sends one tip
- a line that is lost while sending does not lose or repeat the tip
- a tip that never landed says so, and goes again with the same code
- when the relay is resting, it says so and gives the values to post directly
- /tip refuses fetch, beacon, image, WebSocket, iframe, WebRTC and more, and leaves nothing in storage
- /claim refuses fetch, beacon, image, WebSocket, iframe, WebRTC and more, and leaves nothing in storage

## The live practice line on real devices

The practice line on the live site, from start to finish, over the real Nym network. The owner ran it by hand on their own devices. A time that nobody measured is not shown.

| Device | Date | Line opened after | Result |
| --- | --- | --- | --- |
| iPhone, Chrome (Safari's engine), home Wi-Fi | 26 December 2026 | 45 s on /tip. Not timed on /claim | Passed. Sealed tip, approval, claim with the code, and the locked part opened. It ended with “Simulated” and “Nothing was saved here.” |
| Laptop, Chrome | 26 December 2026 | Not timed | Passed |

## A robot on the live practice line

| Way | Result |
| --- | --- |
| Over the real Nym network | Not run yet. |
| With a stand-in for Nym, so it checks our site and API but says nothing about Nym | 3 of 3 runs finished, in 16, 10, 11 seconds, on 26 December 2026. The practice company approved after 0, 0, 3 seconds. |
