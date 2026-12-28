import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { complete, mask, samples, stats } from '../scripts/measurements.ts';

describe('Routing report', () => {
  it('shows no latency when every attempt failed', () => {
    assert.deepEqual(stats([], 10), { runs: 10, failed: 10, middle: null, worst: null });
    assert.equal(stats([4,1,3,2], 1).middle, 2.5);
  });
  it('needs ten successes in each arm for every flow', () => {
    const ok = stats(Array(10).fill(1), 0), bad = stats(Array(9).fill(1), 1);
    const pair = {nym: ok, direct: ok};
    assert.ok(complete([pair, pair, pair]));
    assert.ok(!complete([pair, pair, {...pair, direct: bad}]));
    assert.ok(!complete([pair, pair, {...pair, nym: bad}]));
  });
  it('counts failed or missing first attempts and ignores repeated polling', () => {
    const call = {flow:'read', ms:750, ok:true};
    assert.deepEqual(samples([{calls:Array(10).fill(call)}, {calls:[]}, {calls:[{...call,ok:false},call]}], 'read'),
      {runs:3, failed:2, middle:0.75, worst:0.75});
  });
  it('keeps full IPs and unexpected echo responses out of the report', () => {
    assert.equal(mask('192.0.2.1'), '192.0.x.x');
    assert.equal(mask('2001:db8::1'), 'IPv6 (hidden)');
    assert.equal(mask('error'), 'no answer');
  });
});
