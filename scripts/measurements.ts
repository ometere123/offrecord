import { isIP } from 'node:net';

export function mask(address: string) {
  if (isIP(address) === 4) return address.split('.').slice(0, 2).join('.') + '.x.x';
  if (isIP(address) === 6) return 'IPv6 (hidden)';
  return 'no answer';
}

export function stats(good: number[], failed: number) {
  const sorted = [...good].sort((a, b) => a - b);
  if (!sorted.length) return { runs: failed, failed, middle: null, worst: null };
  const i = Math.floor(sorted.length / 2);
  const middle = (sorted[i]! + sorted[Math.floor((sorted.length - 1) / 2)]!) / 2;
  return { runs: sorted.length + failed, failed, middle, worst: sorted.at(-1)! };
}

// Count independent practice journeys. Polling a code ten times in one run is one sample.
export function samples(runs: {calls: {flow: string; ok: boolean; ms: number}[]}[], flow: string) {
  const good: number[] = [];
  for (const run of runs) {
    const call = run.calls.find(c => c.flow === flow);
    if (call?.ok && Number.isFinite(call.ms) && call.ms >= 0) good.push(call.ms / 1000);
  }
  return stats(good, runs.length - good.length);
}

type Stats = ReturnType<typeof stats>;
export function complete(rows: {nym: Stats; direct: Stats}[]) {
  return rows.length >= 3 && rows.every(row => [row.nym, row.direct].every(
    s => s.runs - s.failed >= 10 && s.middle !== null && s.worst !== null
  ));
}
