'use client';
// Either the real desk or the sample, never both. While the sample is on the screen, the real desk and its wallet code are not running.
import { useEffect, useRef, useState } from 'react';
import { Desk } from './desk';
import { Sample } from './sample';

export function DeskView() {
  const [sample, setSample] = useState(false), moved = useRef(false);
  useEffect(() => { if (moved.current) document.getElementById(sample ? 'sample-title' : 'see-sample')?.focus(); }, [sample]);
  const show = (on: boolean) => { moved.current = true; setSample(on); };
  return sample ? <Sample onLeave={() => show(false)} /> : <Desk onSample={() => show(true)} />;
}
