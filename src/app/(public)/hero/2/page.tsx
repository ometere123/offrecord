// Hero 2, "The window": an office block at night. Someone in there knows, and the bar covers their face.
import type { Metadata, Viewport } from 'next';
import { Buttons, Foot, LINE, OFF, ON, Record, Shot, Start, Three, Top } from '../words';
import '../motion.css';
import './window.css';

export const metadata: Metadata = { title: 'Hero 2: The window | Offrecord' };
export const viewport: Viewport = { themeColor: '#0a0b10' };

export default function WindowHero() {
  return (
    <div className="win" data-hero>
      <Top className="win-top" />
      <main>
        <div className="win-view"><div className="win-block">
          <Shot name="window" alt="An office block at night. One window is lit, and a person stands behind the curtain. A black bar covers their face." />
          <div className="win-room win-room-1"><Shot name="window-1" alt="" /></div><div className="win-room win-room-2"><Shot name="window-2" alt="" /></div><div className="win-room win-room-3"><Shot name="window-3" alt="" /></div>
          <div className="win-off" aria-hidden="true" /><i className="win-bar" aria-hidden="true" />
        </div></div>
        <div className="win-words"><h1><span>{ON}</span> <span>{OFF}</span></h1><p className="win-line">{LINE}</p><Buttons className="win-buttons" /><Three className="win-three" /></div>
        <Record className="win-record" />
      </main>
      <Foot className="win-foot" /><Start />
    </div>
  );
}
