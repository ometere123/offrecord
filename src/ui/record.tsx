// The record card, and the black bar. It says "Example" until a real payout exists.
import type { ReactNode } from 'react';
export const Bar = ({ hides }: { hides: string }) => <><span className="unseen">{hides}</span><i className="bar" aria-hidden="true" /></>;
export const Yes = () => <><span className="unseen">Yes</span><i className="tick" aria-hidden="true" /></>;
export const Row = ({ name, children, className }: { name: string; children: ReactNode; className?: string }) => <div className={className}><dt>{name}</dt><dd>{children}</dd></div>;
export const ExampleRecord = () => (
  <dl className="record" aria-label="Example record">
    <Row name="Case 2" className="case"><span className="tag">Example</span></Row><Row name="Reward">5.00 USDT</Row><Row name="Locked"><Yes /></Row><Row name="Approved"><Yes /></Row><Row name="Released"><Yes /></Row>
    <Row name="Paid to" className="payee"><Bar hides="Blacked out" /></Row>
  </dl>
);
