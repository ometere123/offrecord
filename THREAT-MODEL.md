# Threat model

<!-- Written by scripts/documents.ts from the saved files. Change those, not this. -->
What Offrecord protects, from whom, and what is left. The site shows the same tables on [Proof](https://offrecord-two.vercel.app/proof#threats).

| Attacker | Tries to | What stops them | What is left |
| --- | --- | --- | --- |
| The company | Find the tipster from the money | Nym, private swap, new ZEC address | The tip’s own words may give someone away |
| The company | Read the tip and not pay | Locked part, public record of tips and payments | It can still refuse to approve |
| The company | Approve its own fake tip | Nothing | It looks as if it paid |
| A thief | Copy a sealed tip and claim the reward | Envelope is tied to the claim key | None known |
| A thief | Change where a claim pays | Signature covers the address | None known |
| Our server | Swap in its own payout address | The page checks NEAR’s signed quote | None known, if the page itself is honest |
| Our server | Quietly ask NEAR for a public swap | The two-address check on NEAR’s public status page | If NEAR gives no clear answer, the tipster is trusting us, and the page says so |
| Our server | Serve a dishonest page | Open code, and the commit of each release shown on Proof | Few people will check. A signed offline copy is future work |
| One BNB Chain server | Give a false inbox key | Two servers must agree | Both could collude |
| A watcher | Match a tip to a person by time | The page advises waiting before sending and before claiming | Few users means weak cover |
| A flood of junk | Fill an inbox | Stamp, daily budget | A rich attacker can post directly |
| Our page host, Vercel | See who opened the tip page | A warning on the page, with advice for more cover | It sees the visit and the internet address, but never the tip |
| Someone with the device | Find the code later | Nothing is stored | Browser history shows a visit |
| A future computer | Open old sealed tips | Nothing | Tips stay on chain for good |

## Who can see what

| Fact | Public | Company | Our server | NEAR | Tipster’s internet provider |
| --- | --- | --- | --- | --- | --- |
| Company, brief, reward, dates | Yes | Yes | Yes | The reward | No |
| That a tip arrived, and when | Yes | Yes | Yes | No | No |
| What the tip says | No | Yes | No | No | No |
| The locked part | No | Once the tipster claims | No | No | No |
| Tipster’s internet address | No | No | Only Vercel, our page host, when the page loads | No | They provide it |
| That someone uses Nym | No | No | No | No | Yes |
| When the reward was paid, and how much | Yes | Yes | Yes | Yes | No |
| Which ZEC address got it | No | No | Yes | Yes | No |
| Who owns that ZEC address | No | No | No | No | No |
| What they do with the ZEC | No | No | No | No | No |

The last two rows hold only if the address is new and the tipster never links it to their name. In practice cases our server plays the company, so it can read those tips.

## What our server keeps

The next transaction number, used stamps for two days, daily totals, the last block searched for payouts, and the public address and transaction of each payout. After a refund, also the address NEAR gave for the last new quote, and how often we sent that code money for gas. For one hour it also keeps when a tip asked for a quote, and the one-time address NEAR gave. It keeps no tip, no code, no ZEC address and no internet address. It reads no header, and its request logs are off.

## What it does not protect against

- **Your words can name you.** Offrecord hides where a tip came from and where the money went. It can’t hide a detail that only you would know.
- **Loading the page is a direct connection.** Your browser must fetch the page before Nym can run, so Vercel, our page host, sees your internet address and that you opened the page. Vercel keeps its own record of visits, and we found no setting to turn that off.
- **The company judges.** It can read a tip and approve nobody. Its public record shows that, and nothing forces it to be fair. It can also approve a tip that it wrote itself.
- **NEAR sees the swap.** It knows the amount and the new ZEC address, and may share its records with authorities. Private swaps are for approved developers, and that access can be withdrawn.
- **“Released” is not “arrived”.** The contract releases the reward once. After that, NEAR has to swap it. If the swap fails, the USDT comes back to your code, and you can try again.
- **Few users means weak cover.** If one person writes to a company in a week, timing alone says a lot. Wait before you send, and wait before you claim.
- **Lose the code, lose the reward.** We keep no copy, and nobody can reset it.
- **Sealed tips stay on BNB Chain for good.** If the sealing is ever broken by a future computer, old tips could be read.
- **The law still applies.** A real company would need legal advice before paying someone it cannot identify. You may owe tax. This is not legal advice.
- **Nobody has audited this.** It is a hackathon build. Do not use it for a tip that could put you in danger.
