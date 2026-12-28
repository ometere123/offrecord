import type { Metadata } from 'next';
import { listCases, type ListedCase } from '../../../net/cases';
import { PRACTICE } from '../../../practice-case';
import { networkOf, type Line } from '../../../settings';
import { Frame } from '../../../ui/frame';
import { TipForm } from './tip-form';

export const metadata: Metadata = { title: 'Send a tip | Offrecord' };

export default async function Tip({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const line: Line = (await searchParams).line === 'practice' ? 'practice' : 'main';
  // The practice case is opened fresh for each visitor once their line is open, so only its text is known here.
  const practice: ListedCase = { id: 0, title: PRACTICE.title, text: PRACTICE.text, reward: String(PRACTICE.reward), tipsClose: 0, decideBy: 0, company: PRACTICE.company };
  const { cases, down } = line === 'practice' ? { cases: [practice], down: false } : await listCases(networkOf(line));
  return (
    <Frame here={line === 'main' ? '/tip' : undefined}>
      <div className="wrap narrow">
        <div className="head"><h1>{line === 'practice' ? 'Send a practice tip' : 'Send a tip'}</h1>
          <p className="lead">{line === 'practice' ? 'You are Zac. Use invented details only. Our server plays the company and can read your practice tip. The sealed tip stays on a public test network. Allow about four minutes.' : 'Write what you know. It is sealed on this device, and only the company can open it.'}</p></div>
        <TipForm line={line} cases={cases} down={down} />
      </div>
    </Frame>
  );
}
