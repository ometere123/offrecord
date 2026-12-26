// Hero 3, "The bar": the whole screen is the public page, and the black bar is big enough to stand behind.
import type { Metadata, Viewport } from 'next';
import { Buttons, Foot, LINE, OFF, ON, Record, Start, Three, Top } from '../words';
import '../motion.css';
import './bar.css';

export const metadata: Metadata = { title: 'Hero 3: The bar | Offrecord' };
export const viewport: Viewport = { themeColor: '#e9e2d0' };

export default function BarHero() {
  return (
    <div className="bar3" data-hero>
      <Top className="bar3-top" />
      <main>
        <div className="bar3-slab" aria-hidden="true" />
        <h1><span className="on">{ON}</span> <span className="off">{OFF}</span></h1>
        <div className="bar3-ask"><p className="bar3-line">{LINE}</p><Buttons className="bar3-buttons" /></div>
        <Record className="bar3-record" />
        <Three className="bar3-three" />
      </main>
      <Foot className="bar3-foot" /><Start />
    </div>
  );
}
