import type { Metadata } from 'next';
import type { Line } from '../../../settings';
import { Frame } from '../../../ui/frame';
import { ClaimForm } from './claim-form';

export const metadata: Metadata = { title: 'Claim | Offrecord' };

export default async function Claim({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const line: Line = (await searchParams).line === 'practice' ? 'practice' : 'main';
  return (
    <Frame here={line === 'main' ? '/claim' : undefined}>
      <div className="wrap narrow">
        <div className="head"><h1>{line === 'practice' ? 'Claim your practice reward' : 'Claim'}</h1><p className="lead">{line === 'practice' ? 'All this page needs is your code. The contract pays practice USDT for real, on a public test network.' : 'All you need is your callback code. Any device will do.'}</p></div>
        <ClaimForm line={line} />
      </div>
    </Frame>
  );
}
