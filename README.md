# Offrecord

Companies pay rewards for tips, but whoever collects one has to give a name or a wallet. So the people who know the most say nothing.
**Offrecord locks a reward on BNB Chain and accepts a sealed tip. The testnet demo releases Practice USDT and simulates the final swap to private ZEC.**

![The Offrecord home page. An office block at night with one lit window. A black bar covers the face of the person inside.](docs/home.jpg)

**Live:** [offrecord-two.vercel.app](https://offrecord-two.vercel.app), on the BNB Chain test network
**Demo:** [Walkthrough](docs/DEMO.md) · [Submission materials](docs/SUBMISSION.md)

> A hackathon build. Not audited. Do not use it for a tip that could put you in danger.

## Judges start here

| Time | What to do |
| --- | --- |
| 1 minute | Open [Trace](https://offrecord-two.vercel.app/trace) and press “Ask NEAR now”. Then try to steal the reward. |
| 5 minutes | Take the [practice line](https://offrecord-two.vercel.app/tip?line=practice) from start to finish. It is free and needs no wallet. |
| 10 minutes | Run the tests below, read the [routing report](docs/ROUTING.md), and check the [contract](docs/EVIDENCE.md) on BscScan. |

One table for each track is in [JUDGES.md](JUDGES.md) and on [/judges](https://offrecord-two.vercel.app/judges).

## How it works

1. **The company locks the reward.** USDT goes into a contract with no owner and no pause button.
2. **You send a sealed tip.** Your browser seals it for the company’s key, and sends it through the Nym network. You get a 28-character callback code. Keep the code yourself. The sealed tip remains on the public chain.
3. **The company approves one tip.** From then on it can’t take the reward back, unless nobody claims it for 90 days.
4. **You claim with your code.** Your browser makes a signature that names where the money goes. The contract pays a one-time NEAR address, and NEAR swaps it to a private Zcash address that you made for this.

| Part | What it hides | What happens without it |
| --- | --- | --- |
| BNB Chain contract | Nothing. It proves that the reward was locked and paid | You would have to trust the company to pay |
| Nym | Your internet address | The server you write to could find you |
| NEAR’s private swap | The link from the reward to where it went | Anyone could follow the money |
| Zcash | Who received it, and how much | The last hop would be public |

## What is real

| Part | Today |
| --- | --- |
| The contract, sealed tips, approval and claims | Real, on the public test network, with Practice USDT that is worth nothing |
| The private line | Real. Tip and Claim send everything over Nym, or not at all |
| NEAR’s signed private quotes | Real, and never paid |
| The swap to private ZEC | **Simulated.** NEAR has no test network, and the page says so at that step |
| A payout with real money | **Not yet.** The site says “Waiting for the first real payout” wherever one is needed |
| The companies and cases | Invented. In practice cases, our own server plays the company, so it can read those tips |

## Who can see what

The full table is on [Proof](https://offrecord-two.vercel.app/proof#who) and in [THREAT-MODEL.md](THREAT-MODEL.md). In short: the public sees the company, the reward and the payout. The company sees what the tip says. NEAR and our server see the new ZEC address, but not who owns it. Vercel, which hosts the pages, sees your internet address when the page loads. Nobody can see your name on the record. [All limits](https://offrecord-two.vercel.app/proof#limits).

## Verify a revision

Run `SAVE=1 npm test` from a clean Git checkout after installing dependencies and browsers. This records the tested commit, Node version and browser versions. The generated report is a separate change. The Verify Offrecord workflow retains the JSON as a build artifact. A historical report without a commit cannot establish the status of the current revision.

## Run it

You need Node 22. Everything runs on your own computer, spends nothing and needs no key.

```
npm ci
npx playwright install --with-deps chromium webkit
npm test
```

`npm test` compiles the contract, builds the site, and runs every test in Chromium and WebKit. Both chains, NEAR and Nym are played by stand-ins, so the tests do not prove that a real Nym line opens. [The routing report](docs/ROUTING.md) lists the runs that do.

| Command | Does |
| --- | --- |
| `npm run dev` | Starts the site on your computer, against the test network |
| `npm run evidence` | Runs the six attacks on the live contract and saves the answers |
| `npm run practice` | A robot browser takes the live practice line from start to finish |
| `npm run report` | Measures the real Nym network, and writes the routing report. Run it on a normal home connection |
| `npm run deploy:testnet` | Puts both contracts on the test network. Needs your own test wallet |
| `npm run real` | The three runs with our own money. It only looks, unless the owner has given the exact words for a step. `RUN=testnet` rehearses it |

| Folder | Holds |
| --- | --- |
| `contracts/` | The contract |
| `src/core/` | Sealing, the callback code, the quote check, the Zcash address check |
| `src/net/` | The one doorway for a tipster’s page, and the list of what may pass through it |
| `src/app/(private)/` | Tip and Claim, with a strict policy of their own |
| `src/app/(public)/` | Every other page |
| `src/server/` | The API, a Cloudflare Worker. It holds the relay wallet and the NEAR key |
| `docs/evidence/` | The saved files behind every number on the site |

### Post a tip without our server

If our relay is resting, or if you don’t want to use it, the sealed tip can go straight to the contract. The tip page then shows the case number, the claim key, the lock and the sealed envelope. Call `postTip(caseId, claimKey, lockHash, envelope)` on [the contract](https://testnet.bscscan.com/address/0x1f118af88cfd3038ee8d3c2c78508de95d3cb511) from any wallet.

**That wallet becomes public.** Don’t use one that leads to you, and don’t open BscScan from your own internet connection if that matters. Your callback code works in the same way afterwards.

## Limits

- Your own words can give you away. We can’t hide a detail that only you would know.
- Loading the page is a direct connection, so our host sees it.
- The company judges. It can read a tip and approve nobody, and it can approve a tip that it wrote itself.
- NEAR sees the swap, and may share its records with authorities.
- If you lose the code, you lose the reward.
- With few users, timing alone can point to someone.
- A real company would need legal advice before paying someone it can’t identify. You may owe tax. This is not legal advice.

The rest are in [THREAT-MODEL.md](THREAT-MODEL.md). Ideas we left out are in [LATER.md](LATER.md).

## Credits

We learned facts from other builders’ public work, and took no code: [Mailslot](https://github.com/nobosslab/mailslot) (payout times and costs), [Crowdline](https://github.com/softalpha0/Crowdline) (the public status check), [Underdoor](https://github.com/LSUDOKO/underdoor) and [No Return Address](https://github.com/Kamukage3e/no-return-address) (how Nym behaves).

Built with Next.js, viem, Hardhat, Solady, the noble cryptography libraries and Nym’s mix-fetch. The hero picture is our own, made from simple shapes in Blender. See [design/](design/README.md).

## Licence

[MIT](LICENSE). Made by PAPITO.
