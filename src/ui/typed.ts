'use client';
// Keeps what someone typed or chose before the page's own code had loaded, for example on a slow phone. React starts every field empty, so it would forget it.
import { useEffect } from 'react';

export function useTyped(fields: Record<string, (value: string) => void>) {
  useEffect(() => { for (const [id, set] of Object.entries(fields)) { const e = document.querySelector<HTMLInputElement>(`#${id}, input[name="${id}"]:checked`); if (e?.value) set(e.value); } }, []);
}
