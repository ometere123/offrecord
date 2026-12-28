# Offrecord submission

## X post draft

A whistleblower should be able to claim a reward without naming themselves. Offrecord locks a bounty on BNB Chain, seals the tip and routes requests through Nym. Try the testnet demo with invented details. The final ZEC swap is simulated. https://offrecord-two.vercel.app

## Evidence checklist

- Link the [demo](https://offrecord-two.vercel.app/judges), the reviewed revision and the published video and X post on [HackQuest](https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon).
- Use only fictional tips. The practice server plays the company and can read them. The sealed record is public and persistent.
- For Nym, run `npm run report` on a connection that can open the mixnet. Allow at least ten successful first attempts per flow on each route. Review the redacted echo comparison, direct-call checks, failure counts and timings in [the report](ROUTING.md). An empty report means the benchmark is outstanding.
- For ZEC, link a verifiable end-to-end settlement before claiming delivery. A private quote lookup or testnet reward release alone cannot demonstrate a ZEC receipt.
- Keep real-money operations separate. The test suite uses local substitutes. Never publish a tip, callback code, signing material or a personal receiving address.
