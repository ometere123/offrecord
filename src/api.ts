// What the pages and the API agree on: the text a claim key signs, and the puzzle for a practice case. No network calls here.
import { utf8ToBytes } from './core/bytes.ts';
export type Action = 'quote' | 'payout' | 'gas' | 'practice';
/** Six lines. The claim key signs them, so nobody else can ask about a tip. */
export const requestText = (action: Action, chain: number, tipId: number, zec: string, time: number) => ['offrecord/api/1', action, chain, tipId, zec || '-', time].join('\n');
/** The stamp for a practice case is bound to a random name and the time instead of an envelope. */
export const practiceSeal = (time: number) => utf8ToBytes(`offrecord/practice/${time}`);
