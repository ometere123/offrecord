// Hero 1, "The file": one public record under a desk lamp. The bar strikes out the name.
import type { Metadata, Viewport } from 'next';
import { Buttons, Foot, LINE, OFF, ON, RECORD_ALT, Shot, Start, Three, Top } from '../words';
import '../motion.css';
import './file.css';

export const metadata: Metadata = { title: 'Hero 1: The file | Offrecord' };
export const viewport: Viewport = { themeColor: '#070403' };

export default function FileHero() {
  return (
    <div className="file" data-hero>
      <Top className="file-top" />
      <main>
        <div className="file-words"><h1><span>{ON}</span> <span>{OFF}</span></h1><p className="file-line">{LINE}</p><Buttons className="file-buttons" /></div>
        <div className="file-view"><div className="file-desk">
          <Shot name="file" alt={RECORD_ALT} />
          {/* The payee line before the bar. It is wiped away from left to right. */}
          <div className="file-before"><Shot name="file-before" alt="" /></div>
          <div className="file-dark" aria-hidden="true" />
        </div></div>
        <Three className="file-three" />
      </main>
      <Foot className="file-foot" /><Start />
    </div>
  );
}
