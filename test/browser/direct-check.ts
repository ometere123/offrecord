// Tries to go around Nym on purpose, to prove that it can't be done. Test builds only.
// There are two locks. The leak guard stops the page's own calls. The browser's policy must also stop a call where the guard is not present, so
// that one is made from a blank inner frame, which has its own untouched fetch and inherits our policy.
export type Outcome = { guard: 'refused' | 'NOT refused'; policy: 'refused' | 'answered' | 'unclear'; why: string };

/** "answered" means a server replied, even though the reply itself is hidden from us. "refused" needs the browser to name our rule. Anything else is unclear. */
export async function goAround(url: string, body?: string): Promise<Outcome> {
  let guard: Outcome['guard'] = 'NOT refused', ruled = false;
  try { await window.fetch(url, { mode: 'no-cors' }); } catch (e) { if (String(e).includes('Leak guard')) guard = 'refused'; }
  const frame = document.createElement('iframe'); frame.hidden = true; document.body.append(frame);
  const inside = frame.contentWindow as (Window & typeof globalThis) | null, to = new URL(url).origin;
  if (!inside) { frame.remove(); return { guard, policy: 'unclear', why: 'the browser gave no inner frame to test from' }; }
  const seen = (e: SecurityPolicyViolationEvent) => { if (e.effectiveDirective === 'connect-src' && e.disposition === 'enforce' && e.blockedURI.startsWith(to)) ruled = true; };
  inside.document.addEventListener('securitypolicyviolation', seen); document.addEventListener('securitypolicyviolation', seen);
  try {
    await inside.fetch(url, { mode: 'no-cors', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15_000), ...(body ? { method: 'POST', body } : {}) });
    return { guard, policy: 'answered', why: '' };
  } catch (e) { for (let i = 0; i < 20 && !ruled; i++) await new Promise((r) => setTimeout(r, 50)); return { guard, policy: ruled ? 'refused' : 'unclear', why: String((e as Error)?.message ?? e) }; }
  finally { document.removeEventListener('securitypolicyviolation', seen); frame.remove(); }
}
