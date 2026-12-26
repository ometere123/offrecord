'use client';
// Holds the opening movement until its pictures have loaded, so nobody misses it on a slow connection.
import { useEffect } from 'react';

export function Start() {
  useEffect(() => {
    const page = document.querySelector<HTMLElement>('[data-hero]'); if (!page) return;
    const seen = [...page.querySelectorAll('img')].filter((i) => i.offsetWidth > 0).map((i) => i.decode().catch(() => {}));
    let live = true; void Promise.race([Promise.all(seen), new Promise((r) => setTimeout(r, 6000))]).then(() => { if (live) page.dataset.go = ''; });
    return () => { live = false; };
  }, []);
  return null;
}
