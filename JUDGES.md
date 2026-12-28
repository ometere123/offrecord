# For judges

<!-- Written by scripts/documents.ts from the saved files. Change those, not this. -->
Companies pay rewards for tips, but collecting one means giving a name. Offrecord locks the reward in public, takes the tip sealed, and pays it out as private ZEC.

The same page, live: https://offrecord-two.vercel.app/judges

| Time | What to do | Start here |
| --- | --- | --- |
| 1 minute | Open Trace. Press “Ask NEAR now”. Try one of the six attacks on the live contract. | [Open Trace](https://offrecord-two.vercel.app/trace) |
| 5 minutes | Open a private line and send a sealed tip. It is free, and needs no wallet. Write down your code. The practice company approves you in about 15 seconds. Claim with the code. The swap to ZEC is simulated. | [Try it free](https://offrecord-two.vercel.app/tip?line=practice) |
| 10 minutes | Run the tests with three commands. Read the routing report. Check the contract on BscScan. | [Open Proof](https://offrecord-two.vercel.app/proof) |

```
npm ci
npx playwright install --with-deps chromium webkit
npm test
```

## ZEC

*A new reason to hold ZEC: getting paid when you can’t give a name.*

| Judged on | What we did | Check it |
| --- | --- | --- |
| Working flow | Lock, sealed tip, approval and claim work on the test network, from a clean browser with only the code. The swap to private ZEC is simulated there. **Still to come: The first real payout to a private ZEC address.** | [Practice line](https://offrecord-two.vercel.app/tip?line=practice) |
| ZEC adoption | Every tipster needs a new Zcash wallet before they can be paid. The claim page explains how to get one, and NoirWallet can hand over its address with one button. | [Claim](https://offrecord-two.vercel.app/claim) |
| Value to BNB Chain | Public money, private people. Any BNB Chain project can open a case with a normal wallet. | [For companies](https://offrecord-two.vercel.app/desk) |
| User experience | Nothing for a tipster to install or sign up for. One code is all there is to keep. It works on a phone 360 pixels wide, and by keyboard. | [Practice line](https://offrecord-two.vercel.app/tip?line=practice) |
| Adoption potential | Reward schemes that need a name lose people like Zac. The contract is open to any company, and it has no owner. | [The problem](https://offrecord-two.vercel.app/#problem) |

## NEAR

*The amount and time are public on purpose. The secret is the person, and that is exactly what confidential intents hide.*

| Judged on | What we did | Check it |
| --- | --- | --- |
| Originality | The contract pays a one-time address that the tipster’s own signature names. A private swap starts there. Our page checks NEAR’s signature on the quote, so our server can’t swap in its own address. | [quote.ts](src/core/quote.ts) |
| A clear target user | Someone who knows something, is owed a reward, and can’t afford to be found. | [Zac’s story](https://offrecord-two.vercel.app/#problem) |
| Production readiness | Before anyone signs, the page asks NEAR’s public page about two swaps. If it can find the private one, the claim stops. If a swap is refunded, the code alone can try again. **Still to come: One real private payout.** | [Ask NEAR now](https://offrecord-two.vercel.app/trace#near) |
| What the design adds | NEAR hides where the money went. The contract proves that it was locked and paid. Nym hides where the tip came from. Take away one, and the tipster can be found or cheated. | [Who can see what](https://offrecord-two.vercel.app/proof#who) |

## Nym

*A tipster’s location is as dangerous as their name.*

| Judged on | What we did | Check it |
| --- | --- | --- |
| Flow coverage | Every request a tipster’s page makes after it has loaded goes through one file, over Nym, or it is not sent. There is no direct fallback. | [net.ts](src/net/net.ts) |
| Routing report | Every flow, every direct connection that remains and why, and the blocked attempts. The runs that failed are listed too. **Still to come: Speeds over real Nym, on our own phone and laptop.** | [Routing report](https://offrecord-two.vercel.app/proof#routing) |
| Works on BNB Chain | Reading a case from two servers, posting a tip and claiming a reward all go to BNB Chain through Nym. | [Practice line](https://offrecord-two.vercel.app/tip?line=practice) |
| BNB stack | One contract with no owner, tested against 19 attacks and 400 random moves. The network fees are paid by our relay, so the tipster needs no wallet. | [Offrecord.sol](contracts/Offrecord.sol) |

## What is real

The contract, the sealing and the private line are real, on a public test network. The swap to ZEC is simulated there, because NEAR has no test network. No payout with real money has happened yet. The full list is on [Proof](https://offrecord-two.vercel.app/proof#real).
