import type { Metadata } from 'next';
import { Frame } from '../../../ui/frame';
import { DeskView } from './view';
import './desk.css';

export const metadata: Metadata = { title: 'For companies | Offrecord' };

export default function DeskPage() {
  return (
    <Frame here="/desk">
      <div className="wrap desk">
        <div className="head"><h1>Lock a reward. Read what comes in.</h1><p className="lead">You are on the record here. This page uses your own connection and your own wallet, because the company is public. The person who writes to you is not.</p></div>
        <DeskView />
      </div>
    </Frame>
  );
}
